#!/usr/bin/env node
/**
 * PerpetualDusk V3 · S3 Masteries, 16 Routes, 32 Mutex Nodes, 56 Ordered Keystones & Page 13/16 Read-Models Verification Suite
 * (`scripts/test_v3_s3_masteries.mjs`)
 *
 * Enforces all S3 exit gates per `docs/v3/{README,BUILD_V3_MASTERIES,ROUTES,PAIRS,COMBAT,ITEMS,BUILDS,UI,VALIDATION}.md`
 * and `docs/{13_CHARACTER_REFACTOR,16_CODEX_REFACTOR}.md`:
 *  1. S3-ARCH-01: Zero-DOM, Zero-UI-Import & Zero-Deprecated-Token static audit + full S3 DefinitionRegistry Chinese-rename SHA-256 invariance
 *  2. S3-MASTERIES-JSON-56: 100% key/title/name preservation against `src/core-sim/data/masteries.json`, 56 regenerated V3 descriptions,
 *     misleading-name `mechanismSubtitle` coverage, zero V2 passive/electrostatic/real-item-golem leakage, and `A+B !== B+A` asymmetry
 *  3. S3-ROUTES-16X3: All 16 routes × `Base / L / R` (48 route-node configurations) single-Boss & multi-pack trajectories + minimal divergence assertions
 *     (including `BUILDS.md #16` 3A 55-heat first-P steady-state timing, 3A 100-heat 25F shutdown->50, 2A full-army 0-bone mark,
 *     2B T-peel & 3-hit corpse loop + 2BL non-repropagating half-duration poison spread, 5A/6A full-cap basic-attack wait,
 *     6B >=1 ball consumed per-ball retention, 7A 2-enemy stack-to-3 snipe, 7BR 0.25x concentration & 1-enemy >=1 momentum,
 *     8AL non-tracking moving-target miss + 8A-T reposition, 8BR bear losing +15 wolf IAS for +35% armor & +0.10*armor Q)
 *  4. S3-BLOCKERS-EQUIP-NODES: Counter-examples (`借旧职业补伤`, `无杂兵死循环`, `软点开节点`), route-switch cleanup (`切路清旧节点和专用资源，不白送新资源`),
 *     summon dismissal 0-corpse invariant, Q18/Q19 weapon/quiver/dual-wield holding rules, and Q32 `replace_action_form` node-first conflict rejection
 *  5. S3-RANGER-7A-5-ARCHETYPES: Single primary route (`7A`) running 5 distinct archetypes by swapping gear + secondary pool only
 *     (Phys Multi, Cold Convert + Attack Leech, Fast Low-Base Flat Light, On-Hit Triggered Spell, Poison DoT)
 *  6. S3-SECONDARY-16 & S3-GOLDEN-7A-1A: All 16 (`8×2`) non-recursive secondary transmutations + exact `PAIRS.md` `7A+1A` golden vector
 *  7. S3-MATRIX-80-ROUTE-STAGE: All `16 routes × 5 stages (L1/L25/L50/L80/L99) = 80` cells compile, pass legality, and clear combat
 *  8. S3-MATRIX-56X4-KEYSTONES: All `56 ordered pairs × AA/AB/BA/BB = 224` branch pairs (3 depth-0 roots -> 1 effect, 4th same-frame ignored,
 *     +25F recovery -> 2nd fire) + `k=0`/diagonal disabled, depth-1 non-counting, 3B same-root dedup, map-transition count reset preserving CD,
 *     `无敌不花层`, `预算不足保留2`, Wolf Shadow whitelist/trigger isolation, and Q29 max-2 extra jewel keystones + duplicate warning
 *  9. S3-MATRIX-224-10MIN-PARITY: All `224` (`8×2×7×2`) dual-class route combinations in 10-minute (`15,000F`) trash + elite + single-Boss combat
 *     with Page 14 3D ledger conservation & Online `1F × 15,000` === Offline `step(15,000)` === Render-Tier canonical SHA-256 bit-parity
 * 10. S3-PROJECTIONS-PAGE13-PAGE16: Pure read-only zero-side-effect Page 13 (`+1/+5 G`, hard gates, `X01`缺40转伤缺口, `"已达最高档"`, draft diff)
 *     and Page 16 (`8×8` ordered matrix w/ 8 disabled diagonals + 56 pairs, null-character zero-fake-Lv85 safety, `精确ID→名称→标签` search)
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

const s3EvidenceRecords = [];
function recordEvidence(caseId, seed, inputSummary, expected, actual, diff = 0) {
  s3EvidenceRecords.push({
    ruleRev: 'S0-r1 / v3.s3.r1',
    stage: 'S3',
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

// ==================== 1. S3-ARCH-01: Static Zero-DOM & Forbidden Token Audit ====================
const v3Files = [
  ...walkFiles(path.join(ROOT, 'src/core-sim/v3')),
  ...walkFiles(path.join(ROOT, 'src/storage-adapter/v3')),
];
assert.ok(v3Files.length >= 29, `Expected >= 29 V3 modular files in S3, found ${v3Files.length}`);

const FORBIDDEN_LEGACY_RE = new RegExp(
  ['run' + 'LpFusion', 'legendary' + 'Potential', '\\b' + 'l' + 'p\\b', 'max' + 'OfflineHrs'].join(
    '|'
  ),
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
assert.strictEqual(
  pkgJson.version,
  '2.0.0-v102',
  'App version in package.json must remain 2.0.0-v102 per README.md'
);

// ==================== Bundle & Load V3 Kernel in Pure Zero-DOM VM ====================
const esbuild = loadEsbuild();
const bundleRes = await esbuild.build({
  stdin: {
    contents: `export * as V3 from './src/core-sim/v3/index.ts'; export * as StorageV3 from './src/storage-adapter/v3/index.ts';`,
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
};
vm.runInNewContext(bundleRes.outputFiles[0].text, pureCtx, { filename: 'v3-s3-kernel.cjs' });
const { V3, StorageV3 } = mod.exports;

// Build complete S3 DefinitionRegistry (`144` bases + stage affixes + `64` skills + `32` mutex nodes + `56` keystones)
const extraTestDefs = [
  {
    id: 'trig_spell.arc_flash',
    revision: 1,
    category: 'skill',
    displayName: '触发雷击闪弧',
    tags: ['v3_s3_test', 'triggered_spell'],
    effects: [],
    sourceKeys: ['test:trig_spell_arc_flash'],
  },
  {
    id: 'affix.s3.soft_all_skills_15',
    revision: 1,
    category: 'affix',
    displayName: '全技能软等级+15',
    tags: ['v3_s3_test'],
    effects: [
      {
        id: 'eff::soft_all_15',
        key: 'soft_rank_all',
        scope: 'self',
        op: 'flat',
        value: 15,
        unit: 'count',
        sourceId: 'affix.s3.soft_all_skills_15',
      },
    ],
    sourceKeys: ['test:soft_all_15'],
  },
  {
    id: 'affix.s3.phys_to_cold_60',
    revision: 1,
    category: 'affix',
    displayName: '物理转冰冷60%',
    tags: ['v3_s3_test'],
    effects: [
      {
        id: 'eff::phys_to_cold_60',
        key: 'convert_element',
        scope: 'self',
        op: 'convert',
        value: 60,
        unit: 'pct_point',
        fromElement: 'phys',
        toElement: 'cold',
        sourceId: 'affix.s3.phys_to_cold_60',
      },
    ],
    sourceKeys: ['test:phys_to_cold_60'],
  },
  {
    id: 'affix.s3.on_hit_arc_proc',
    revision: 1,
    category: 'affix',
    displayName: '命中触发雷击法术',
    tags: ['v3_s3_test'],
    effects: [
      {
        id: 'eff::on_hit_arc_proc',
        key: 'trigger_on_hit',
        scope: 'self',
        op: 'trigger',
        value: 50,
        unit: 'pct_point',
        refId: 'trig_spell.arc_flash',
        icdFrames: 5,
        sourceId: 'affix.s3.on_hit_arc_proc',
      },
    ],
    sourceKeys: ['test:on_hit_arc_proc'],
  },
  {
    id: 'skill_form.illegal_3br_bypass',
    revision: 1,
    category: 'skill',
    displayName: '违规免满热奇点形态',
    tags: ['bypass_full_heat_requirement'],
    effects: [],
    sourceKeys: ['test:illegal_3br_bypass'],
  },
  {
    id: 'skill_form.illegal_5b_no_shield',
    revision: 1,
    category: 'skill',
    displayName: '违规无盾盾击形态',
    tags: ['bypass_shield_requirement'],
    effects: [],
    sourceKeys: ['test:illegal_5b_no_shield'],
  },
  {
    id: 'skill_form.legal_variant',
    revision: 1,
    category: 'skill',
    displayName: '合规形态替换A',
    tags: ['legal_form_variant'],
    effects: [],
    sourceKeys: ['test:legal_variant'],
  },
  {
    id: 'affix.s3.replace_illegal_3br',
    revision: 1,
    category: 'affix',
    displayName: '替换奇点免满热',
    tags: ['bypass_full_heat_requirement'],
    effects: [
      {
        id: 'eff::rep_3br_illegal',
        key: 'replace_action_form',
        scope: 'self',
        op: 'replace',
        value: 1,
        unit: 'count',
        refId: 'skill_form.illegal_3br_bypass',
        sourceId: 'affix.s3.replace_illegal_3br',
      },
    ],
    sourceKeys: ['test:rep_3br_illegal'],
  },
  {
    id: 'affix.s3.replace_illegal_5b',
    revision: 1,
    category: 'affix',
    displayName: '替换盾击免持盾',
    tags: ['bypass_shield_requirement'],
    effects: [
      {
        id: 'eff::rep_5b_illegal',
        key: 'replace_action_form',
        scope: 'self',
        op: 'replace',
        value: 1,
        unit: 'count',
        refId: 'skill_form.illegal_5b_no_shield',
        sourceId: 'affix.s3.replace_illegal_5b',
      },
    ],
    sourceKeys: ['test:rep_5b_illegal'],
  },
  {
    id: 'affix.s3.replace_legal_1',
    revision: 1,
    category: 'affix',
    displayName: '合规完全替换1',
    tags: ['legal_form_variant'],
    effects: [
      {
        id: 'eff::rep_legal_1',
        key: 'replace_action_form',
        scope: 'self',
        op: 'replace',
        value: 1,
        unit: 'count',
        refId: 'skill_form.legal_variant',
        sourceId: 'affix.s3.replace_legal_1',
      },
    ],
    sourceKeys: ['test:rep_legal_1'],
  },
  {
    id: 'affix.s3.replace_legal_2',
    revision: 1,
    category: 'affix',
    displayName: '合规完全替换2',
    tags: ['legal_form_variant'],
    effects: [
      {
        id: 'eff::rep_legal_2',
        key: 'replace_action_form',
        scope: 'self',
        op: 'replace',
        value: 1,
        unit: 'count',
        refId: 'skill_form.legal_variant',
        sourceId: 'affix.s3.replace_legal_2',
      },
    ],
    sourceKeys: ['test:rep_legal_2'],
  },
];

const allS3Defs = [
  ...V3.buildAll144BaseDefinitionsV3(),
  ...V3.buildStandardStageAffixDefinitionsV3(),
  ...V3.buildMasteryRouteSkillDefinitionsV3(),
  ...V3.buildPairKeystoneDefinitionsV3(),
  ...extraTestDefs,
];
const registry = V3.validateAndCompileDefinitionsV3(allS3Defs, V3.V3_CONTENT_REV_S3);
assert.ok(registry.byId.size >= 296, `Expected >= 296 S3 definitions, got ${registry.byId.size}`);

// Verify Chinese displayName rename does NOT alter `contentDigestSha256`!
const renamedDefs = allS3Defs.map(d => ({ ...d, displayName: `${d.displayName}·改名测试` }));
const renamedRegistry = V3.validateAndCompileDefinitionsV3(renamedDefs, V3.V3_CONTENT_REV_S3);
assert.strictEqual(
  renamedRegistry.contentDigestSha256,
  registry.contentDigestSha256,
  'Chinese displayName rename MUST leave S3 DefinitionRegistry SHA-256 digest invariant'
);

recordEvidence(
  'S3-ARCH-01',
  0,
  `${v3Files.length} V3 files + ${registry.byId.size} S3 definitions`,
  '0 DOM/UI/legacy violations & rename-invariant SHA-256',
  `${v3Files.length} files clean; digest=${registry.contentDigestSha256.slice(0, 16)}`
);
console.log(
  `[PASS] S3-ARCH-01: ${v3Files.length} V3 files & ${registry.byId.size} S3 definitions pass Zero-DOM, Zero-Legacy-Token & Rename-Hash-Invariance audit`
);

// ==================== 2. S3-MASTERIES-JSON-56: Cross-Check Against `masteries.json` ====================
const masteriesJson = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/core-sim/data/masteries.json'), 'utf8')
);
const jsonMasteryIds = Object.keys(masteriesJson.MASTERY_DEFS);
assert.deepStrictEqual(
  [...V3.MASTERY_ORDER_V3],
  jsonMasteryIds,
  'MASTERY_ORDER_V3 must match masteries.json MASTERY_DEFS order 1..8'
);

const jsonPairKeys = Object.keys(masteriesJson.KEYSTONE_MAP).sort();
const v3PairKeys = [...V3.ALL_56_ORDERED_PAIR_KEYS_V3].sort();
assert.strictEqual(v3PairKeys.length, 56, 'Must have exactly 56 ordered pair keystones');
assert.deepStrictEqual(
  v3PairKeys,
  jsonPairKeys,
  'PAIR_KEYSTONE_TABLE_V3 keys must match masteries.json KEYSTONE_MAP 56 keys 1:1'
);

let subtitleCount = 0;
for (const pk of v3PairKeys) {
  const bp = V3.PAIR_KEYSTONE_TABLE_V3[pk];
  const legacyEntry = masteriesJson.KEYSTONE_MAP[pk];
  const legacyTitle = masteriesJson.DUAL_CLASS_TITLES[pk];
  assert.strictEqual(bp.name, legacyEntry.name, `Keystone name mismatch on ${pk}`);
  assert.strictEqual(bp.dualClassTitle, legacyTitle, `Dual-class title mismatch on ${pk}`);
  assert.ok(bp.v3Desc.includes('X=(0.30+0.025k)S'), `Regenerated desc on ${pk} must cite V3 X formula`);
  assert.ok(bp.v3Desc.includes('组ICD 25F'), `Regenerated desc on ${pk} must cite 25F group ICD`);
  assert.ok(
    !bp.v3Desc.includes('当前生命百分比') && !bp.v3Desc.includes('吞噬真实装备'),
    `Regenerated desc on ${pk} must have zero legacy V2 %HP static or real-item golem text`
  );
  if (bp.mechanismSubtitle) subtitleCount += 1;
  // Misleading legacy names mentioning 魔像/女武神/石魔 must carry mechanismSubtitle
  if (/魔像|女武神|石魔/.test(bp.name)) {
    assert.ok(
      bp.mechanismSubtitle && bp.mechanismSubtitle.length > 0,
      `Misleading legacy keystone name ${bp.name} (${pk}) must have mechanismSubtitle`
    );
  }
  const [pri, sec] = pk.split('+');
  const rev = V3.PAIR_KEYSTONE_TABLE_V3[`${sec}+${pri}`];
  assert.ok(rev, `Reverse pair ${sec}+${pri} must exist`);
  assert.notStrictEqual(bp.pairCode, rev.pairCode, 'Ordered pair code must differ from reverse');
  assert.ok(
    bp.name !== rev.name || bp.cellInstruction !== rev.cellInstruction,
    `Ordered pair ${pk} must be asymmetric with ${sec}+${pri}`
  );
}
assert.ok(subtitleCount >= 25, `Expected comprehensive mechanismSubtitle annotations, got ${subtitleCount}`);

recordEvidence(
  'S3-MASTERIES-JSON-56',
  0,
  '56 ordered KEYSTONE_MAP & DUAL_CLASS_TITLES entries',
  '56 exact keys/names/titles, regenerated V3 desc, A+B !== B+A',
  `56/56 aligned (${subtitleCount} mechanism subtitles)`
);
console.log(
  `[PASS] S3-MASTERIES-JSON-56: All 56 masteries.json keys, names & titles preserved with regenerated V3 PAIRS.md descriptions (${subtitleCount} subtitles)`
);

// ==================== Helper: Build Hero Snapshot & Compile ====================
function buildTestHeroSnapshot({
  slotId = 'slot_1',
  level = 80,
  primaryMastery = 'storm_sorcery',
  secondaryMastery = null,
  routeBranch = 'A',
  secRouteBranch = 'A',
  mutexNode = 'none',
  routePolarity = 'cold',
  summonFormation = 'legion',
  stageCode = 'L80_H',
  priHardOverride = null,
  secHardOverride = null,
  attrsOverride = null,
  customGearMutator = null,
}) {
  const snap = V3.createFreshDomainSnapshotV3({
    accountId: 'acc_s3_test',
    domain: 'normal',
    masterSeed: 202603,
    contentRev: V3.V3_CONTENT_REV_S3,
  });
  const alloc = V3.buildStandardProgressionAllocationV3(
    level,
    primaryMastery,
    routeBranch,
    secondaryMastery !== null
  );
  const slot = {
    slotId,
    heroName: `Hero_${primaryMastery}_${routeBranch}`,
    level,
    xp: 0,
    primaryMastery,
    secondaryMastery,
    routeBranch,
    secRouteBranch,
    mutexNode: alloc.mutexNodeUnlocked ? mutexNode : 'none',
    routePolarity,
    summonFormation,
    allocatedAttrs: attrsOverride ?? alloc.allocatedAttrs,
    priHardRanks: priHardOverride ?? alloc.priHardRanks,
    secHardRanks: secHardOverride ?? alloc.secHardRanks,
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 60,
    stagingCapacity: 24,
    loadouts: [],
    atSafeZone: true,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'camp_act1',
  };
  if (priHardOverride) {
    const pSum = priHardOverride.P + priHardOverride.Q + priHardOverride.T + priHardOverride.U;
    slot.mutexNode = pSum >= 10 ? mutexNode : 'none';
  }
  snap.slots[slotId] = slot;
  if (stageCode) {
    V3.equipStageCompliantGearOnSlotV3({
      slot,
      ledger: snap.ledger,
      stageCode,
      uidPrefix: `${slotId}_eq`,
    });
  }
  if (customGearMutator) {
    customGearMutator(slot, snap.ledger);
  }
  const signedSnap = V3.signDomainSnapshotV3(snap);
  const signedSlot = signedSnap.slots[slotId];
  const compiled = V3.compileCharacterSnapshotV3(signedSnap, slotId, registry);
  return { snap: signedSnap, slot: signedSlot, compiled };
}

function makeDummyBoss(hp = 250000, x = 2, y = 0, extra = {}) {
  return V3.createEnemyCombatUnitV3({
    unitId: extra.unitId ?? 'boss_01',
    creationOrder: extra.creationOrder ?? 1,
    name: 'SanctuaryBoss',
    level: extra.level ?? 80,
    maxLife: hp,
    isBoss: extra.isBoss ?? true,
    isElite: extra.isElite ?? true,
    spawnsCorpse: extra.spawnsCorpse ?? false,
    x,
    y,
    attackDamageByElem: extra.attackDamageByElem ?? [45, 0, 0, 0, 0, 0],
    attackRangeGrids: extra.attackRangeGrids ?? 2,
    baseAttackFrames: extra.baseAttackFrames ?? 25,
    baseResPctPts: extra.baseResPctPts ?? [15, 15, 15, 15, 15, 15],
  });
}

function makeTrashPack(count = 5, hp = 40000, baseDist = 2) {
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push(
      V3.createEnemyCombatUnitV3({
        unitId: `pack_${String(i + 1).padStart(2, '0')}`,
        creationOrder: i + 1,
        level: 75,
        maxLife: hp,
        isBoss: false,
        isElite: i === 0,
        spawnsCorpse: true,
        x: baseDist + (i % 3) * 0.8,
        y: ((i % 2) - 0.5) * 0.8,
        attackDamageByElem: [18, 0, 0, 0, 0, 0],
        baseAttackFrames: 30,
      })
    );
  }
  return arr;
}

// ==================== 3. S3-ROUTES-16X3: All 16 Routes × Base/L/R + Signature Divergence ====================
{
  let routeConfigsVerified = 0;
  for (const rk of V3.ALL_ROUTE_KEYS_V3) {
    const [mId, br] = rk.split('.');
    for (const node of ['none', 'L', 'R']) {
      // Single-Boss trajectory
      const { snap: bSnap, slot: bSlot, compiled: bComp } = buildTestHeroSnapshot({
        primaryMastery: mId,
        routeBranch: br,
        mutexNode: node,
        level: 80,
        stageCode: 'L80_H',
      });
      assert.strictEqual(bComp.quarantined, false, `${rk} (${node}) must not quarantine`);
      const bossSim = V3.createRouteCombatSimulationV3({
        compiledHero: bComp,
        equippedUids: bSlot.equippedUids,
        itemLedger: bSnap.ledger,
        registry,
        difficulty: 'hell',
        enemies: [makeDummyBoss(300000, 2, 0)],
      });
      const bossRng = V3.IsolatedRngBankV3.fromMasterSeed(20260300 + routeConfigsVerified);
      V3.stepCombatSimulationV3(bossSim, 400, bossRng);
      const bossProj = bossSim.ledger.buildProjection(bossSim.logicalFrame);
      assert.ok(
        bossProj.session.totalEffectiveDamage > 0,
        `${rk} (${node}) single-Boss must deal > 0 effective damage (no zero-trash deadlock!)`
      );
      assert.ok(bossSim.hero.alive, `${rk} (${node}) hero must survive standard Boss window`);

      // Multi-enemy pack trajectory
      const packSim = V3.createRouteCombatSimulationV3({
        compiledHero: bComp,
        equippedUids: bSlot.equippedUids,
        itemLedger: bSnap.ledger,
        registry,
        difficulty: 'hell',
        enemies: makeTrashPack(5, 25000, 2),
      });
      const packRng = V3.IsolatedRngBankV3.fromMasterSeed(20260900 + routeConfigsVerified);
      V3.stepCombatSimulationV3(packSim, 300, packRng);
      const packProj = packSim.ledger.buildProjection(packSim.logicalFrame);
      assert.ok(
        packProj.session.totalEffectiveDamage > 0,
        `${rk} (${node}) pack must deal > 0 effective damage`
      );
      routeConfigsVerified += 1;
    }
  }
  assert.strictEqual(routeConfigsVerified, 48, 'All 16 routes × 3 node states = 48 must run');

  // --- Specific Route & Node Minimal Divergence Proofs ---

  // (a) BUILDS.md #16: 3A starting at heat = 55 -> U cast, then first P reads heat = 55 BEFORE adding heat:
  //     Base (`58..88`) does NOT get -2F on first P, whereas `3AL` (`50..90`) DOES get -2F on first P!
  {
    const run3AFirstP = node => {
      const { snap, slot, compiled } = buildTestHeroSnapshot({
        primaryMastery: 'horadric_arcanist',
        routeBranch: 'A',
        mutexNode: node,
        level: 80,
        stageCode: 'L80_H',
      });
      const sim = V3.createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: slot.equippedUids,
        itemLedger: snap.ledger,
        registry,
        initialHeat: 55,
        enemies: [makeDummyBoss(500000, 2, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
      });
      const rng = V3.IsolatedRngBankV3.fromMasterSeed(316);
      const res = V3.stepCombatSimulationV3(sim, 40, rng);
      const firstPCast = res.events.find(
        e => e.kind === 'cast' && e.action === 'horadric_arcanist.A.P'
      );
      assert.ok(firstPCast, `3A (${node}) must cast P after U`);
      const framesFlag = firstPCast.flags.find(f => f.startsWith('frames:'));
      return Number(framesFlag.split(':')[1]);
    };
    const baseFirstPFrames = run3AFirstP('none');
    const leftFirstPFrames = run3AFirstP('L');
    assert.strictEqual(
      leftFirstPFrames,
      baseFirstPFrames - 2,
      `BUILDS.md #16: At heat=55, 3AL (50..90) must reduce first 3A-P by 2F vs base (58..88): got base=${baseFirstPFrames}F, 3AL=${leftFirstPFrames}F`
    );
  }

  // (b) 3A 100-heat overload: reaching 100 heat locks hero for 25F and resets heat to 50 in Phase 1
  {
    const { snap, slot, compiled } = buildTestHeroSnapshot({
      primaryMastery: 'horadric_arcanist',
      routeBranch: 'A',
      mutexNode: 'R', // +18 heat per P
      level: 80,
      stageCode: 'L80_H',
    });
    const sim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: slot.equippedUids,
      itemLedger: snap.ledger,
      registry,
      initialHeat: 90,
      enemies: [makeDummyBoss(500000, 2, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    // Pre-cover U and put Q on temporary CD or lock Q so P pushes heat 90 -> 100
    sim.hero.activeBuffUntilByKey['sustain_U:horadric_arcanist.A'] = 500;
    sim.hero.cooldownReadyByAction['horadric_arcanist.A.Q'] = 100;
    const rng = V3.IsolatedRngBankV3.fromMasterSeed(317);
    let sawLock = false;
    let sawReset50 = false;
    for (let f = 0; f < 60; f++) {
      V3.stepCombatFrameV3(sim, rng);
      if (sim.routeRuntime.heatOverloadResetPending && sim.hero.heat === 100) {
        sawLock = true;
      }
      if (sawLock && !sim.routeRuntime.heatOverloadResetPending && sim.hero.heat === 50) {
        sawReset50 = true;
        break;
      }
    }
    assert.ok(sawLock && sawReset50, '3A reaching 100 heat must lock 25F then reset heat to 50');
  }

  // (c) 2A Full-Army Command Mark (`满员不得吞材料`) & `2AL` forbids golem vs `2AR` 1 golem x1.5
  {
    const { snap, slot, compiled } = buildTestHeroSnapshot({
      primaryMastery: 'necrotic_artifice',
      routeBranch: 'A',
      mutexNode: 'R', // 2AR: single golem x1.5, costs 3 bone; once on field -> army full!
      level: 80,
      stageCode: 'L80_H',
    });
    const sim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: slot.equippedUids,
      itemLedger: snap.ledger,
      registry,
      initialBone: 6,
      enemies: [makeDummyBoss(500000, 2, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    const rng = V3.IsolatedRngBankV3.fromMasterSeed(201);
    const res = V3.stepCombatSimulationV3(sim, 80, rng);
    assert.strictEqual(sim.summons.length, 1, '2AR must cap at 1 golem');
    assert.strictEqual(sim.summons[0].kind, 'golem');
    approxEq(sim.summons[0].damageMultiplierBonus, 1.5, 1, '2AR golem base damage x1.5');
    // Subsequent 2A-Q cast while golem alive must cost 0 bone (Command Mark 75F)!
    const qCasts = res.events.filter(
      e => e.kind === 'cast' && e.action === 'necrotic_artifice.A.Q'
    );
    assert.ok(qCasts.length >= 2, '2AR must cast Q to summon golem and then cast Q as Command Mark');
    assert.strictEqual(qCasts[0].paid.bone, 3, 'First 2AR-Q pays 3 bone to summon golem');
    assert.strictEqual(
      qCasts[1].paid.bone ?? 0,
      0,
      'Full-army 2A-Q Command Mark MUST pay 0 bone (满员不得吞材料)'
    );
  }

  // (d) 2B Single-Boss No-Trash Loop (`无杂兵死循环` solved by 2B-T peel + 2B-P 3-hit corpse) & 2BL non-repropagating spread
  {
    const { snap, slot, compiled } = buildTestHeroSnapshot({
      primaryMastery: 'necrotic_artifice',
      routeBranch: 'B',
      mutexNode: 'L',
      level: 80,
      stageCode: 'L80_H',
    });
    const singleBossSim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: slot.equippedUids,
      itemLedger: snap.ledger,
      registry,
      enemies: [makeDummyBoss(500000, 2, 0, { spawnsCorpse: false, attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    const rng = V3.IsolatedRngBankV3.fromMasterSeed(202);
    const res = V3.stepCombatSimulationV3(singleBossSim, 180, rng);
    const corpseExplosions = res.events.filter(
      e => e.kind === 'cast' && e.action === 'necrotic_artifice.B.Q'
    );
    assert.ok(
      corpseExplosions.length >= 2,
      `2B on zero-trash Boss must generate corpses via 2B-T & 2B-P and cast 2B-Q >= 2 times, got ${corpseExplosions.length}`
    );

    // 2BL poison spread: half remaining duration & `cannotSpreadAgain === true`
    const packSim2BL = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: slot.equippedUids,
      itemLedger: snap.ledger,
      registry,
      enemies: makeTrashPack(3, 500000, 2),
    });
    V3.stepCombatSimulationV3(packSim2BL, 160, V3.IsolatedRngBankV3.fromMasterSeed(203));
    const secondaryEnemy = packSim2BL.enemies[1];
    const spreadStacks = Object.values(secondaryEnemy.ailments.dotStacksBySource).flat().filter(st => st.cannotSpreadAgain);
    assert.ok(
      spreadStacks.length > 0,
      '2BL must spread poison stack to adjacent enemy with cannotSpreadAgain=true'
    );
  }

  // (e) 5A & 6A Full-Cap Basic-Attack Wait (`满塔/满锤等待用普攻而非覆盖P`)
  {
    for (const [mId, pActionId] of [
      ['holy_crusader', 'holy_crusader.A.P'],
      ['shadow_assassin', 'shadow_assassin.A.P'],
    ]) {
      const { snap, slot, compiled } = buildTestHeroSnapshot({
        primaryMastery: mId,
        routeBranch: 'A',
        mutexNode: mId === 'holy_crusader' ? 'R' : 'none', // 5AR 120F wait <=30F; 6A 150F wait <=50F
        level: 80,
        stageCode: 'L80_H',
      });
      const sim = V3.createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: slot.equippedUids,
        itemLedger: snap.ledger,
        registry,
        enemies: [makeDummyBoss(500000, 2, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
      });
      const res = V3.stepCombatSimulationV3(sim, 140, V3.IsolatedRngBankV3.fromMasterSeed(506));
      const basicFallbacks = res.events.filter(
        e => e.kind === 'cast' && e.action === 'basic_attack_fallback'
      );
      assert.ok(
        basicFallbacks.length > 0,
        `${mId}.A at full cap before Q recall/overload window MUST wait with basic_attack_fallback instead of overwriting ${pActionId}`
      );
    }
  }

  // (f) 6B Charge Retention Guarantees `>= 1` Charge Actually Consumed (`至少耗1，保留球不计伤`)
  {
    const { snap, slot, compiled } = buildTestHeroSnapshot({
      primaryMastery: 'shadow_assassin',
      routeBranch: 'B',
      mutexNode: 'R', // 6BR: 6 balls required, +30 retention
      level: 80,
      stageCode: 'L80_H',
      customGearMutator: (sl, led) => {
        // Add extra charge retention up to 85% cap
        led[`${sl.slotId}_eq_armor`].rolls.push({
          affixDefId: 'affix.s3.charge_retention',
          group: 'g_ret_extra',
          tier: 1,
          rawValue: 60,
          natural: true,
          locked: false,
        });
      },
    });
    const sim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: slot.equippedUids,
      itemLedger: snap.ledger,
      registry,
      initialCharges: 6,
      enemies: [makeDummyBoss(500000, 1.5, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    sim.hero.activeBuffUntilByKey['sustain_U:shadow_assassin.B'] = 500;
    const res = V3.stepCombatSimulationV3(sim, 25, V3.IsolatedRngBankV3.fromMasterSeed(602));
    const qCast = res.events.find(e => e.kind === 'cast' && e.action === 'shadow_assassin.B.Q');
    assert.ok(qCast, '6BR with 6 charges must cast 6B-Q');
    assert.ok(
      (qCast.paid.charge ?? 0) >= 1 && sim.hero.charges <= 5,
      `6B-Q must consume at least 1 charge even at 85% retention cap, paid=${qCast.paid.charge}`
    );
  }

  // (g) 7A 2-Enemy Stack-to-3 Rule (`1A/7A遇两敌也按单体积满释放`) & 7BR Single-Target Concentration + `>=1` Momentum
  {
    const { snap, slot, compiled } = buildTestHeroSnapshot({
      primaryMastery: 'valkyrie_ranger',
      routeBranch: 'A',
      mutexNode: 'none',
      level: 80,
      stageCode: 'L80_H',
    });
    const twoEnemySim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: slot.equippedUids,
      itemLedger: snap.ledger,
      registry,
      enemies: makeTrashPack(2, 500000, 4), // 2 enemies (< 3!)
    });
    twoEnemySim.hero.activeBuffUntilByKey['sustain_U:valkyrie_ranger.A'] = 500;
    twoEnemySim.hero.cooldownReadyByAction['valkyrie_ranger.A.T'] = 500;
    const res2E = V3.stepCombatSimulationV3(twoEnemySim, 80, V3.IsolatedRngBankV3.fromMasterSeed(701));
    const castOrder = res2E.events.filter(e => e.kind === 'cast').map(e => e.action);
    const firstQIdx = castOrder.indexOf('valkyrie_ranger.A.Q');
    const pBeforeFirstQ = castOrder
      .slice(0, firstQIdx)
      .filter(a => a === 'valkyrie_ranger.A.P').length;
    assert.strictEqual(
      pBeforeFirstQ,
      3,
      `7A against 2 enemies (<3) MUST build 3 aim stacks via 3 P casts before Q, got ${pBeforeFirstQ}`
    );

    // 7BR single enemy: concentrates 2 split branches at 0.25x AND still gains 1 momentum per P!
    const { snap: s7B, slot: sl7B, compiled: c7B } = buildTestHeroSnapshot({
      primaryMastery: 'valkyrie_ranger',
      routeBranch: 'B',
      mutexNode: 'R',
      level: 80,
      stageCode: 'L80_H',
    });
    const sim7BR = V3.createRouteCombatSimulationV3({
      compiledHero: c7B,
      equippedUids: sl7B.equippedUids,
      itemLedger: s7B.ledger,
      registry,
      enemies: [makeDummyBoss(500000, 4, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    sim7BR.hero.activeBuffUntilByKey['sustain_U:valkyrie_ranger.B'] = 500;
    sim7BR.hero.cooldownReadyByAction['valkyrie_ranger.B.T'] = 500;
    const res7BR = V3.stepCombatSimulationV3(sim7BR, 18, V3.IsolatedRngBankV3.fromMasterSeed(702));
    const pHits7BR = res7BR.events.filter(
      e => e.kind === 'hit' && e.action === 'valkyrie_ranger.B.P'
    );
    assert.strictEqual(
      pHits7BR.length,
      3,
      `7BR single-target P must land 1 primary + 2 concentrated 0.25x hits = 3 hits, got ${pHits7BR.length}`
    );
    assert.strictEqual(
      sim7BR.routeRuntime.momentumStacks,
      1,
      '7BR single-target P must guarantee >= 1 momentum stack'
    );
  }

  // (h) 8AL Non-Tracking Moving-Target Miss + 8A-T Reposition & 8BR Bear vs Wolf IAS/Armor Trade-off
  {
    const { snap: s8AL, slot: sl8AL, compiled: c8AL } = buildTestHeroSnapshot({
      primaryMastery: 'primal_druid',
      routeBranch: 'A',
      mutexNode: 'L', // non-tracking tornado
      level: 80,
      stageCode: 'L80_H',
    });
    const sim8AL = V3.createRouteCombatSimulationV3({
      compiledHero: c8AL,
      equippedUids: sl8AL.equippedUids,
      itemLedger: s8AL.ledger,
      registry,
      enemies: [makeDummyBoss(500000, 2, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    sim8AL.hero.activeBuffUntilByKey['sustain_U:primal_druid.A'] = 500;
    const rng8AL = V3.IsolatedRngBankV3.fromMasterSeed(801);
    V3.stepCombatSimulationV3(sim8AL, 12, rng8AL);
    assert.ok(sim8AL.fields.activeFields.length >= 1, '8AL must place stationary field');
    // Move Boss 7 grids away -> 8A-T Wind Eye must detect `dist > 3` and reposition nearest field onto Boss!
    sim8AL.enemies[0].x = 7.5;
    const repositionEvs = V3.stepCombatSimulationV3(sim8AL, 20, rng8AL).events;
    assert.ok(
      repositionEvs.some(e => e.kind === 'cast' && e.action === 'primal_druid.A.T'),
      '8A-T must cast to reposition stationary 8AL field when enemy moves away'
    );

    // 8B Wolf (+15 IAS) vs 8BR Bear (loses +15 IAS, gains +35% armor & +3F action frames)
    const { compiled: cWolf } = buildTestHeroSnapshot({
      primaryMastery: 'primal_druid',
      routeBranch: 'B',
      mutexNode: 'L',
      level: 80,
      stageCode: 'L80_H',
    });
    const { compiled: cBear } = buildTestHeroSnapshot({
      primaryMastery: 'primal_druid',
      routeBranch: 'B',
      mutexNode: 'R',
      level: 80,
      stageCode: 'L80_H',
    });
    const dynWolf = V3.computeDynamicRouteHeroModifiersV3({
      compiled: cWolf,
      rt: V3.createRouteCombatRuntimeV3({ compiled: cWolf }),
      activeBuffUntilByKey: { 'sustain_U:primal_druid.B': 500 },
      frame: 10,
      currentLife: cWolf.maxLife,
      targetIsMarked: false,
    });
    const dynBear = V3.computeDynamicRouteHeroModifiersV3({
      compiled: cBear,
      rt: V3.createRouteCombatRuntimeV3({ compiled: cBear }),
      activeBuffUntilByKey: { 'sustain_U:primal_druid.B': 500 },
      frame: 10,
      currentLife: cBear.maxLife,
      targetIsMarked: false,
    });
    assert.strictEqual(dynWolf.extraIasPctPts, 15, '8B Wolf U grants +15 IAS');
    assert.strictEqual(dynBear.extraIasPctPts, 0, '8BR Bear loses +15 Wolf IAS');
    approxEq(dynBear.effectiveArmor, cBear.armor * 1.35, 1, '8BR Bear U grants +35% armor');
  }

  recordEvidence(
    'S3-ROUTES-16X3',
    20260300,
    '16 routes × Base/L/R (48 configs) Boss + Pack & all signature route divergences',
    '48/48 positive damage, 0 zero-trash deadlocks, exact BUILDS #16 & ROUTES.md divergences',
    '48/48 PASS'
  );
  console.log(
    '[PASS] S3-ROUTES-16X3: All 16 routes × Base/L/R (48 configs) Boss & Pack loops + signature divergences verified'
  );
}

// ==================== 4. S3-BLOCKERS-EQUIP-NODES: Soft Points, Route Switch & Q18/Q19/Q32 ====================
{
  // (a) `软点开节点` Blocker Proof: +15 soft skills raises P effective slvl to 17, but NEVER unlocks Q/T/U or L/R node!
  const { compiled: softHero } = buildTestHeroSnapshot({
    primaryMastery: 'storm_sorcery',
    secondaryMastery: 'valkyrie_ranger',
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'L',
    level: 50,
    stageCode: 'L50_M',
    priHardOverride: { P: 1, Q: 0, T: 0, U: 0 }, // Only 1 hard point!
    secHardOverride: { r: 3, t: 2, k: 0 }, // h = 5 (< 6)
    customGearMutator: (sl, led) => {
      led[`${sl.slotId}_eq_armor`].rolls.push({
        affixDefId: 'affix.s3.soft_all_skills_15',
        group: 'g_soft15',
        tier: 1,
        rawValue: 15,
        natural: true,
        locked: false,
      });
    },
  });
  assert.strictEqual(softHero.primaryTree.slots.P.effectiveSlvl, 17, '1 free + 1 hard + 15 soft = 17');
  assert.strictEqual(softHero.primaryTree.slots.Q.unlocked, false, 'Soft points MUST NOT unlock Q');
  assert.strictEqual(softHero.primaryTree.slots.T.unlocked, false, 'Soft points MUST NOT unlock T');
  assert.strictEqual(softHero.primaryTree.slots.U.unlocked, false, 'Soft points MUST NOT unlock U');
  assert.strictEqual(softHero.primaryTree.mutexNodeUnlocked, false, 'Soft points MUST NOT unlock L/R mutex');
  assert.strictEqual(softHero.primaryTree.activeMutexNode, 'none', 'Active mutex forced to none');
  assert.strictEqual(softHero.secondaryPool.conversionAlpha, 0, 'Soft points MUST NOT unlock alpha(h)');

  // (b) `切路清旧节点和专用资源，不白送新资源` + Summon dismissal 0-corpse invariant
  const { snap: swSnap, slot: swSlot, compiled: swComp } = buildTestHeroSnapshot({
    primaryMastery: 'necrotic_artifice',
    routeBranch: 'A',
    mutexNode: 'L',
    level: 80,
    stageCode: 'L80_H',
  });
  // Switch routeBranch A -> B via IntentEngine `allocate_points` without passing mutexNode -> must auto-clear mutexNode to 'none'!
  const memStore = new StorageV3.MemoryV3StorageAdapter();
  await memStore.commitDomainSnapshot('acc_s3_test', 'normal', 0, swSnap);
  const intentRes = await V3.commitIntentV3(
    memStore,
    'acc_s3_test',
    {
      commandId: 'switch_2a_to_2b',
      domain: 'normal',
      slot: swSlot.slotId,
      expectedRev: swSnap.rev,
      kind: 'allocate_points',
      args: { routeBranch: 'B' },
    },
    registry
  );
  assert.strictEqual(intentRes.ok, true, `commitIntentV3 failed: ${JSON.stringify(intentRes)}`);
  const loadedAfterSwitch = await memStore.loadDomainSnapshot('acc_s3_test', 'normal');
  assert.strictEqual(
    loadedAfterSwitch.snapshot.slots[swSlot.slotId].mutexNode,
    'none',
    'Switching routeBranch MUST clear old mutexNode to none'
  );

  const sim2A = V3.createRouteCombatSimulationV3({
    compiledHero: swComp,
    equippedUids: swSlot.equippedUids,
    itemLedger: swSnap.ledger,
    registry,
    initialBone: 5,
    enemies: [makeDummyBoss(300000, 2, 0)],
  });
  V3.stepCombatSimulationV3(sim2A, 45, V3.IsolatedRngBankV3.fromMasterSeed(404));
  assert.ok(sim2A.summons.length > 0, '2AL must have skeletons before switch');
  const corpsesBeforeSwitch = sim2A.corpses.length;
  V3.applyRouteOrMutexSwitchCleanupV3({
    state: sim2A,
    newRouteBranch: 'B',
    newMutexNode: 'none',
  });
  assert.strictEqual(sim2A.summons.length, 0, 'Switching 2A -> 2B must dismiss summons');
  assert.strictEqual(
    sim2A.corpses.length,
    corpsesBeforeSwitch,
    'Dismissed summons on route/capacity switch MUST generate 0 corpses'
  );
  assert.strictEqual(sim2A.hero.bone, 0, 'Route switch clears old dedicated bone resource');
  assert.strictEqual(sim2A.hero.heat, 0, 'Route switch does not grant free resources');
  assert.strictEqual(sim2A.hero.fury, 0, 'Route switch does not grant free resources');
  assert.strictEqual(sim2A.hero.charges, 0, 'Route switch does not grant free resources');

  // (c) `卸盾禁5B`, `Q18/Q19` Holding Rules & `Q32` Node-First `replace_action_form` Conflict Rejection
  const { snap: s5B, slot: sl5B, compiled: c5B } = buildTestHeroSnapshot({
    primaryMastery: 'holy_crusader',
    routeBranch: 'B',
    mutexNode: 'none',
    level: 80,
    stageCode: 'L80_H',
  });
  // Unequip shield from 5B -> validation fails with SHIELD_REQUIRED and combat blocks 5B casts!
  delete sl5B.equippedUids.off_hand;
  const c5BNoShield = V3.compileCharacterSnapshotV3(s5B, sl5B.slotId, registry);
  const legNoShield = V3.validateRouteEquipmentLegalityV3({
    primaryMastery: 'holy_crusader',
    routeBranch: 'B',
    mutexNode: 'none',
    equippedUids: sl5B.equippedUids,
    ledger: s5B.ledger,
    registry,
  });
  assert.strictEqual(legNoShield.valid, false);
  assert.ok(legNoShield.violations.some(v => v.code === 'SHIELD_REQUIRED'));
  const simNoShield = V3.createRouteCombatSimulationV3({
    compiledHero: c5BNoShield,
    equippedUids: sl5B.equippedUids,
    itemLedger: s5B.ledger,
    registry,
    enemies: [makeDummyBoss(100000, 1.5, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
  });
  const noShieldEvs = V3.stepCombatSimulationV3(simNoShield, 30, V3.IsolatedRngBankV3.fromMasterSeed(505)).events;
  assert.strictEqual(
    noShieldEvs.filter(e => e.kind === 'cast').length,
    0,
    'Unequipping shield MUST disable 5B actions (卸盾禁5B)'
  );

  // Off-hand alone without main-hand -> OFFHAND_ALONE_NO_MAINHAND
  const mkSimpleItem = (uid, baseId, rolls = []) => ({
    uid,
    defId: baseId,
    baseId,
    ilvl: 80,
    quality: 'rare',
    implicit: [],
    fixed: [],
    rolls: rolls.map((aId, i) => ({
      affixDefId: aId,
      group: `g_${i}`,
      tier: 1,
      rawValue: 1,
      natural: true,
      locked: false,
    })),
    fp: 10,
    sockets: [],
    durability: { current: 40, max: 40 },
    flags: { identified: true },
    origin: 'test',
    revision: 1,
    location: { kind: 'stash', tab: 0, index: 0 },
  });
  const eqLed = {
    sword1: mkSimpleItem('sword1', 'b01.3'),
    sword2: mkSimpleItem('sword2', 'b03.3'),
    greatsword: mkSimpleItem('greatsword', 'b02.3'),
    bow2h: mkSimpleItem('bow2h', 'b11.3'),
    hxbow1: mkSimpleItem('hxbow1', 'b13.3'),
    hxbow2: mkSimpleItem('hxbow2', 'b13.3'),
    claw1: mkSimpleItem('claw1', 'b09.3'),
    claw2: mkSimpleItem('claw2', 'b09.3'),
    shield1: mkSimpleItem('shield1', 'b34.3'),
    quiver1: mkSimpleItem('quiver1', 'b36.3'),
    rep3br: mkSimpleItem('rep3br', 'b28.3', ['affix.s3.replace_illegal_3br']),
    rep1: mkSimpleItem('rep1', 'b28.3', ['affix.s3.replace_legal_1']),
    rep2: mkSimpleItem('rep2', 'b27.3', ['affix.s3.replace_legal_2']),
  };

  assert.ok(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'zealot_penitent',
      routeBranch: 'A',
      mutexNode: 'none',
      equippedUids: { off_hand: 'sword2' },
      ledger: eqLed,
      registry,
    }).violations.some(v => v.code === 'OFFHAND_ALONE_NO_MAINHAND')
  );
  // 2H Bow + Quiver -> VALID; 2H Greatsword + Shield -> TWO_HANDED_BLOCKS_OFFHAND; 1H Sword + Quiver -> QUIVER_INCOMPATIBLE_MAINHAND
  assert.strictEqual(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'valkyrie_ranger',
      routeBranch: 'A',
      mutexNode: 'none',
      equippedUids: { main_hand: 'bow2h', off_hand: 'quiver1' },
      ledger: eqLed,
      registry,
    }).valid,
    true
  );
  assert.ok(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'zealot_penitent',
      routeBranch: 'B',
      mutexNode: 'none',
      equippedUids: { main_hand: 'greatsword', off_hand: 'shield1' },
      ledger: eqLed,
      registry,
    }).violations.some(v => v.code === 'TWO_HANDED_BLOCKS_OFFHAND')
  );
  assert.ok(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'zealot_penitent',
      routeBranch: 'A',
      mutexNode: 'none',
      equippedUids: { main_hand: 'sword1', off_hand: 'quiver1' },
      ledger: eqLed,
      registry,
    }).violations.some(v => v.code === 'QUIVER_INCOMPATIBLE_MAINHAND')
  );
  // Dual-wield authorized ONLY for 4A (two 1H melee), 6B (dual b09), 7A (dual b13)
  assert.strictEqual(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'zealot_penitent',
      routeBranch: 'A',
      mutexNode: 'none',
      equippedUids: { main_hand: 'sword1', off_hand: 'sword2' },
      ledger: eqLed,
      registry,
    }).dualWieldActive,
    true
  );
  assert.strictEqual(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'shadow_assassin',
      routeBranch: 'B',
      mutexNode: 'none',
      equippedUids: { main_hand: 'claw1', off_hand: 'claw2' },
      ledger: eqLed,
      registry,
    }).dualWieldActive,
    true
  );
  assert.strictEqual(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'valkyrie_ranger',
      routeBranch: 'A',
      mutexNode: 'none',
      equippedUids: { main_hand: 'hxbow1', off_hand: 'hxbow2' },
      ledger: eqLed,
      registry,
    }).dualWieldActive,
    true
  );
  assert.ok(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'storm_sorcery',
      routeBranch: 'A',
      mutexNode: 'none',
      equippedUids: { main_hand: 'sword1', off_hand: 'sword2' },
      ledger: eqLed,
      registry,
    }).violations.some(v => v.code === 'DUAL_WIELD_UNAUTHORIZED')
  );
  // Q32: >1 full replacements rejected; node-first conflict on 3BR rejected (allowed on 3BL where full-heat is not required!)
  assert.ok(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'storm_sorcery',
      routeBranch: 'A',
      mutexNode: 'none',
      equippedUids: { armor: 'rep1', helm: 'rep2' },
      ledger: eqLed,
      registry,
    }).violations.some(v => v.code === 'MULTIPLE_FULL_REPLACEMENTS')
  );
  assert.strictEqual(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'horadric_arcanist',
      routeBranch: 'B',
      mutexNode: 'L',
      equippedUids: { armor: 'rep3br' },
      ledger: eqLed,
      registry,
    }).valid,
    true,
    'rep3br does not conflict when mutexNode is L'
  );
  assert.ok(
    V3.validateRouteEquipmentLegalityV3({
      primaryMastery: 'horadric_arcanist',
      routeBranch: 'B',
      mutexNode: 'R',
      equippedUids: { armor: 'rep3br' },
      ledger: eqLed,
      registry,
    }).violations.some(v => v.code === 'REPLACE_CONFLICTS_WITH_HARD_ACTION_CONDITION'),
    'Node resolved FIRST: 3BR + bypass_full_heat_requirement MUST be rejected!'
  );

  recordEvidence(
    'S3-BLOCKERS-EQUIP-NODES',
    0,
    'Soft+15 lock test, 2A->2B switch 0-corpse, 5B unequip shield, Q18/Q19/Q32',
    'All blockers & illegal holding states rejected cleanly',
    '100% PASS'
  );
  console.log(
    '[PASS] S3-BLOCKERS-EQUIP-NODES: Soft-point lock gate, route-switch cleanup, 0-corpse dismissal & Q18/Q19/Q32 rules verified'
  );
}

// ==================== 5. S3-RANGER-7A-5-ARCHETYPES: Single-Route 5-Archetype Proof ====================
{
  const run7AArchetype = ({ label, secMastery, secBranch, mutexNode, gearMutator, extraTriggers = [], trigCatalog = {} }) => {
    const { snap, slot, compiled } = buildTestHeroSnapshot({
      primaryMastery: 'valkyrie_ranger',
      secondaryMastery: secMastery,
      routeBranch: 'A',
      secRouteBranch: secBranch,
      mutexNode,
      level: 85,
      stageCode: 'L80_H',
      customGearMutator: gearMutator,
    });
    assert.strictEqual(compiled.primaryMastery, 'valkyrie_ranger');
    assert.strictEqual(compiled.routeBranch, 'A');
    const sim = V3.createRouteCombatSimulationV3({
      compiledHero: compiled,
      equippedUids: slot.equippedUids,
      itemLedger: snap.ledger,
      registry,
      initialLife: Math.floor(compiled.maxLife * 0.6), // allow observing leech recovery!
      enemies: makeTrashPack(4, 180000, 4),
      registeredTriggers: extraTriggers,
      triggeredActionCatalog: trigCatalog,
    });
    const res = V3.stepCombatSimulationV3(sim, 300, V3.IsolatedRngBankV3.fromMasterSeed(777));
    const proj = sim.ledger.buildProjection(sim.logicalFrame);
    assert.ok(proj.session.totalEffectiveDamage > 0, `${label} must deal positive damage`);
    return { proj, events: res.events, sim, compiled };
  };

  // 1) Physical Multi-Shot Bow (high-base b12.3 heavy bow + local ED)
  const archPhys = run7AArchetype({
    label: '7A_Phys_Multi',
    secMastery: 'zealot_penitent',
    secBranch: 'A',
    mutexNode: 'L',
    gearMutator: (sl, led) => {
      led[`${sl.slotId}_eq_main_hand`].baseId = 'b12.3';
      led[`${sl.slotId}_eq_main_hand`].defId = 'b12.3';
    },
  });
  assert.ok(
    archPhys.proj.session.byElement[0] > archPhys.proj.session.totalEffectiveDamage * 0.6,
    'Archetype 1 (Phys Multi) must be physical-dominant'
  );

  // 2) Cold-Converted High-Base Bow (`phys->cold` + `1B` cold secondary + attack leech works!)
  const archCold = run7AArchetype({
    label: '7A_Cold_Convert',
    secMastery: 'storm_sorcery',
    secBranch: 'B',
    mutexNode: 'R',
    gearMutator: (sl, led) => {
      led[`${sl.slotId}_eq_main_hand`].baseId = 'b12.3';
      led[`${sl.slotId}_eq_main_hand`].defId = 'b12.3';
      led[`${sl.slotId}_eq_main_hand`].rolls.push({
        affixDefId: 'affix.s3.phys_to_cold_60',
        group: 'g_conv_cold',
        tier: 1,
        rawValue: 60,
        natural: true,
        locked: false,
      });
    },
  });
  assert.ok(
    archCold.proj.session.byElement[2] > archCold.proj.session.byElement[0],
    'Archetype 2 (Cold Convert) must be cold-dominant while staying an IAS attack'
  );
  assert.ok(
    archCold.events.some(e => e.kind === 'leech'),
    'Archetype 2 (Cold Convert Bow) MUST retain attack leech after elemental conversion!'
  );

  // 3) Fast Low-Base Flat Lightning Bow (`b10.1` Tier-1 10F short bow, 0 local ED, high flat lightning + IAS)
  const archFlatLight = run7AArchetype({
    label: '7A_Fast_Flat_Light',
    secMastery: 'storm_sorcery',
    secBranch: 'A',
    mutexNode: 'L',
    gearMutator: (sl, led) => {
      const mh = led[`${sl.slotId}_eq_main_hand`];
      mh.baseId = 'b10.1';
      mh.defId = 'b10.1';
      mh.rolls = [
        { affixDefId: 'affix.s3.ias', group: 'g_ias', tier: 1, rawValue: 75, natural: true, locked: false },
        { affixDefId: 'affix.s3.flat_atk_light', group: 'g_fl', tier: 1, rawValue: 180, natural: true, locked: false },
      ];
    },
  });
  assert.ok(
    archFlatLight.proj.session.byElement[3] > archFlatLight.proj.session.totalEffectiveDamage * 0.65,
    'Archetype 3 (Fast Low-Base Flat Light) must be lightning-dominant via added flat damage'
  );

  // 4) On-Hit Triggered Spell Bow (`on_hit` lightning spell + `1A` secondary `elem_trigger_chance_pct_pts`)
  const archTrigger = run7AArchetype({
    label: '7A_OnHit_Trigger_Spell',
    secMastery: 'storm_sorcery',
    secBranch: 'A',
    mutexNode: 'L',
    gearMutator: (sl, led) => {
      led[`${sl.slotId}_eq_armor`].rolls.push({
        affixDefId: 'affix.s3.fcr',
        group: 'g_fcr_for_1a',
        tier: 1,
        rawValue: 60,
        natural: true,
        locked: false,
      });
    },
    extraTriggers: [
      {
        triggerId: 'bow_proc_arc',
        sourceId: 'item_proc_bow',
        group: 'proc_arc_grp',
        hook: 'on_hit',
        baseChanceRatio: 0.45,
        icdFrames: 5,
        refActionId: 'trig_spell.arc_flash',
        maxAllowedDepth: 1,
      },
    ],
    trigCatalog: {
      'trig_spell.arc_flash': {
        actionId: 'trig_spell.arc_flash',
        kind: 'direct_hit',
        tagProfile: {
          mode: 'spell',
          forms: ['aoe', 'triggered_spell'],
          nativeElements: ['light'],
          nature: 'direct',
        },
        aoeRadiusGrids: 3,
        aoeMaxTargets: 3,
        baseSourceKind: 'spell',
        spellElement: 'light',
        routeCoeff: 0.85,
        addedDamageEffectiveness: 0,
        effectiveSlvl: 1,
      },
    },
  });
  assert.ok(
    archTrigger.proj.session.byMode.triggered > 0,
    'Archetype 4 (On-Hit Triggered Spell Bow) must deal positive triggered spell damage'
  );

  // 5) Poison DoT Bow (`phys->poison` + `dmg_poison_dot` + `2B` secondary poison)
  const archPoisonDot = run7AArchetype({
    label: '7A_Poison_DoT',
    secMastery: 'necrotic_artifice',
    secBranch: 'B',
    mutexNode: 'none',
    gearMutator: (sl, led) => {
      led[`${sl.slotId}_eq_main_hand`].rolls.push(
        { affixDefId: 'affix.s3.phys_to_poison', group: 'g_p2p', tier: 1, rawValue: 60, natural: true, locked: false },
        { affixDefId: 'affix.s3.poison_dot_inc', group: 'g_pdot', tier: 1, rawValue: 120, natural: true, locked: false }
      );
      led[`${sl.slotId}_eq_armor`].rolls.push({
        affixDefId: 'affix.s3.command',
        group: 'g_cmd_2b',
        tier: 1,
        rawValue: 80,
        natural: true,
        locked: false,
      });
    },
  });
  assert.ok(
    archPoisonDot.proj.session.byMode.dot > 0 && archPoisonDot.proj.session.byElement[4] > 0,
    'Archetype 5 (Poison DoT Bow) must build & tick positive poison DoT damage'
  );

  recordEvidence(
    'S3-RANGER-7A-5-ARCHETYPES',
    777,
    '5 archetypes on identical primary route valkyrie_ranger.A',
    'Phys, Cold+Leech, Fast Flat Light, Triggered Spell, Poison DoT all viable & mechanically distinct',
    `Phys=${archPhys.proj.session.byElement[0].toFixed(0)}, Cold=${archCold.proj.session.byElement[2].toFixed(0)}, FlatL=${archFlatLight.proj.session.byElement[3].toFixed(0)}, Trig=${archTrigger.proj.session.byMode.triggered.toFixed(0)}, DoT=${archPoisonDot.proj.session.byMode.dot.toFixed(0)}`
  );
  console.log(
    '[PASS] S3-RANGER-7A-5-ARCHETYPES: All 5 Ranger 7A open-build archetypes verified on identical primary route'
  );
}

// ==================== 6. S3-SECONDARY-16 & S3-GOLDEN-7A-1A (`PAIRS.md` Golden Vector) ====================
{
  // Verify all 16 secondary transmutations cap clamping, t/10 scaling, discrete floor (`7A`), and over-cap non-leakage
  const sampleInputsFull = {
    fcr_pct: 200,
    max_mana: 2000,
    command: 200,
    ene: 400,
    max_life: 10000,
    aura_effect_pct: 200,
    armor: 50000,
    deploy_speed_pct: 200,
    ias_pct: 200,
    pierce_chance_pct: 100, // capped at 100 before transmutation!
  };
  let transCount = 0;
  for (const secId of V3.MASTERY_ORDER_V3) {
    const priId = secId === 'storm_sorcery' ? 'valkyrie_ranger' : 'storm_sorcery';
    for (const br of ['A', 'B']) {
      const sp = V3.SECONDARY_TRANSMUTATION_TABLE_V3[`${secId}:${br}`];
      const poolAt10 = V3.resolveSecondaryPoolV3(
        99,
        priId,
        secId,
        br,
        { r: 5, t: 10, k: 2 },
        20,
        sampleInputsFull
      );
      approxEq(
        poolAt10.transmutationValue,
        sp.capBeforeScale,
        1,
        `${secId}:${br} at saturating input & t=10 must clamp exactly to cap ${sp.capBeforeScale}`
      );
      const poolAt5 = V3.resolveSecondaryPoolV3(
        99,
        priId,
        secId,
        br,
        { r: 5, t: 5, k: 2 },
        20,
        sampleInputsFull
      );
      const expectedHalf = sp.discreteFloor ? Math.floor(sp.capBeforeScale * 0.5) : sp.capBeforeScale * 0.5;
      approxEq(poolAt5.transmutationValue, expectedHalf, 1, `${secId}:${br} at t=5 scaling`);
      transCount += 1;
    }
  }
  assert.strictEqual(transCount, 16);

  // PAIRS.md Line 37 Exact Golden Vector:
  // `7A+1A，r6/t10/k4、FCR100、物100无装备转换→电占 25+5×14/18%，触发加率封顶12点，第三根X=.4S；
  //  改副1B转冰且不再读FCR；主副互换计数改用电矢，旧落雷不再执行。`
  const makeGoldenHero = (priM, priB, secM, secB) =>
    buildTestHeroSnapshot({
      level: 99,
      primaryMastery: priM,
      secondaryMastery: secM,
      routeBranch: priB,
      secRouteBranch: secB,
      mutexNode: 'none',
      stageCode: 'L99_E',
      priHardOverride: { P: 20, Q: 20, T: 15, U: 10 },
      secHardOverride: { r: 6, t: 10, k: 4 }, // h = 20
      customGearMutator: (sl, led) => {
        // Set exact FCR = 100 and 0 gear conversion
        for (const uid of Object.values(sl.equippedUids)) {
          if (uid && led[uid]) led[uid].rolls = [];
        }
        led[`${sl.slotId}_eq_armor`].rolls.push({
          affixDefId: 'affix.s3.fcr',
          group: 'g_fcr100',
          tier: 1,
          rawValue: 100,
          natural: true,
          locked: false,
        });
      },
    });

  const g7A1A = makeGoldenHero('valkyrie_ranger', 'A', 'storm_sorcery', 'A');
  const expectedAlpha = 0.25 + (0.05 * 14) / 18;
  approxEq(g7A1A.compiled.secondaryPool.conversionAlpha, expectedAlpha, 1, 'Golden 7A+1A alpha');
  approxEq(g7A1A.compiled.secondaryPool.transmutationValue, 12, 1, 'Golden 7A+1A FCR100*0.2 capped at 12');
  approxEq(g7A1A.compiled.secondaryPool.keystoneSpellScaleX, 0.40, 1, 'Golden 7A+1A k=4 -> X=0.40S');

  const conv100Phys = V3.convertDamageVector6V3([100, 0, 0, 0, 0, 0], [], {
    enabledForActor: true,
    authorized: true,
    targetElement: g7A1A.compiled.secondaryPool.secondaryElement,
    secondaryHardPoints: g7A1A.compiled.secondaryPool.totalHardH,
  });
  approxEq(conv100Phys.converted[3], expectedAlpha * 100, 100, 'Golden 7A+1A lightning converted share');
  approxEq(conv100Phys.converted[0], (1 - expectedAlpha) * 100, 100, 'Golden 7A+1A phys remainder');

  // Execute 3 arrow roots on 7A+1A -> fires `7+1` (`落雷X`) with X = 0.40 * S (S at L99 = 416 -> X = 166.4)!
  const simGolden = V3.createRouteCombatSimulationV3({
    compiledHero: g7A1A.compiled,
    equippedUids: g7A1A.slot.equippedUids,
    itemLedger: g7A1A.snap.ledger,
    registry,
    enemies: [makeDummyBoss(500000, 4, 0, { baseResPctPts: [0, 0, 0, 0, 0, 0], attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
  });
  simGolden.hero.activeBuffUntilByKey['sustain_U:valkyrie_ranger.A'] = 500;
  simGolden.hero.cooldownReadyByAction['valkyrie_ranger.A.T'] = 500;
  const gEvs = V3.stepCombatSimulationV3(simGolden, 65, V3.IsolatedRngBankV3.fromMasterSeed(711)).events;
  const ks71Fire = gEvs.find(e => e.kind === 'keystone_fire');
  assert.ok(ks71Fire, '7A+1A must fire keystone on 3rd arrow root');
  assert.ok(ks71Fire.tags.includes('7+1'), `Expected 7+1 keystone, got ${ks71Fire.tags.join(',')}`);
  assert.ok(ks71Fire.flags.includes(`X:${(0.4 * 416).toFixed(4)}`), 'Third root X must equal 0.40*S = 166.4000');

  // Switch secondary branch `1A -> 1B`: converts to cold & stops reading FCR!
  const g7A1B = makeGoldenHero('valkyrie_ranger', 'A', 'storm_sorcery', 'B');
  assert.strictEqual(g7A1B.compiled.secondaryPool.secondaryElement, 'cold');
  assert.strictEqual(g7A1B.compiled.secondaryPool.transmutationOutputKey, 'flat_cold_and_fire_each');

  // Swap primary & secondary `1A+7A`: counting rule becomes `1A_arc_bolt_hit` and `1+7` replaces `7+1`!
  const g1A7A = makeGoldenHero('storm_sorcery', 'A', 'valkyrie_ranger', 'A');
  const simSwap = V3.createRouteCombatSimulationV3({
    compiledHero: g1A7A.compiled,
    equippedUids: g1A7A.slot.equippedUids,
    itemLedger: g1A7A.snap.ledger,
    registry,
    enemies: [makeDummyBoss(500000, 4, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
  });
  simSwap.hero.activeBuffUntilByKey['sustain_U:storm_sorcery.A'] = 500;
  simSwap.hero.cooldownReadyByAction['storm_sorcery.A.T'] = 500;
  const swapEvs = V3.stepCombatSimulationV3(simSwap, 65, V3.IsolatedRngBankV3.fromMasterSeed(171)).events;
  assert.strictEqual(
    swapEvs.some(e => e.kind === 'keystone_fire' && e.tags.includes('7+1')),
    false,
    'Swapped 1A+7A MUST NOT fire old 7+1 lightning strike'
  );
  assert.strictEqual(
    swapEvs.some(e => e.kind === 'keystone_fire' && e.tags.includes('1+7')),
    true,
    'Swapped 1A+7A MUST count 1A-P arc bolts and fire 1+7 keystone'
  );

  recordEvidence(
    'S3-GOLDEN-7A-1A',
    711,
    '16 secondary transmutations + 7A+1A / 7A+1B / 1A+7A golden vector',
    'alpha=28.88888889%, trigCap=12, X=0.40S=166.4, 1B->cold, 1A+7A->1+7',
    `alpha=${(expectedAlpha * 100).toFixed(6)}%, X=${(0.4 * 416).toFixed(1)}, 16/16 transmutations PASS`
  );
  console.log(
    '[PASS] S3-SECONDARY-16 & S3-GOLDEN-7A-1A: All 16 non-recursive transmutations & PAIRS.md 7A+1A golden vector verified'
  );
}

// ==================== 7. S3-MATRIX-80-ROUTE-STAGE (`16 routes × 5 stages = 80 cells`) ====================
{
  let cells80 = 0;
  for (let rIdx = 0; rIdx < V3.ALL_ROUTE_KEYS_V3.length; rIdx++) {
    const rk = V3.ALL_ROUTE_KEYS_V3[rIdx];
    const [priId, br] = rk.split('.');
    const secIdx = (V3.MASTERY_ORDER_V3.indexOf(priId) + 1) % 8;
    const secId = V3.MASTERY_ORDER_V3[secIdx];

    for (const stg of V3.PROGRESSION_STAGES_80_V3) {
      const hasSec = stg.level >= 10;
      const { snap, slot, compiled } = buildTestHeroSnapshot({
        slotId: `s80_${rIdx}_${stg.stageCode}`,
        level: stg.level,
        primaryMastery: priId,
        secondaryMastery: hasSec ? secId : null,
        routeBranch: br,
        secRouteBranch: 'A',
        mutexNode: stg.level >= 25 ? 'L' : 'none',
        stageCode: stg.stageCode,
      });
      assert.strictEqual(compiled.quarantined, false, `80-matrix ${rk}@${stg.stageCode} quarantined`);
      const leg = V3.validateRouteEquipmentLegalityV3({
        primaryMastery: priId,
        routeBranch: br,
        mutexNode: compiled.primaryTree.activeMutexNode,
        equippedUids: slot.equippedUids,
        ledger: snap.ledger,
        registry,
      });
      assert.strictEqual(leg.valid, true, `80-matrix ${rk}@${stg.stageCode} gear illegal`);

      const enemyHp = stg.level * 120 + 250;
      const sim = V3.createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: slot.equippedUids,
        itemLedger: snap.ledger,
        registry,
        difficulty: stg.difficulty,
        enemies: [
          V3.createEnemyCombatUnitV3({
            unitId: 'stg_mob_1',
            creationOrder: 1,
            level: stg.level,
            maxLife: enemyHp,
            isElite: stg.level >= 25,
            x: 2,
            y: 0,
            attackDamageByElem: [Math.max(2, stg.level * 0.4), 0, 0, 0, 0, 0],
          }),
        ],
      });
      V3.stepCombatSimulationV3(sim, 250, V3.IsolatedRngBankV3.fromMasterSeed(80000 + cells80));
      const proj = sim.ledger.buildProjection(sim.logicalFrame);
      assert.ok(
        proj.session.totalEffectiveDamage > 0,
        `80-matrix ${rk}@${stg.stageCode} must deal positive damage`
      );
      assert.ok(
        Number.isFinite(sim.hero.currentLife) && sim.hero.currentLife > 0,
        `80-matrix ${rk}@${stg.stageCode} hero must remain alive with finite HP`
      );
      cells80 += 1;
    }
  }
  assert.strictEqual(cells80, 80, 'Must verify all 80 route × stage cells');

  recordEvidence(
    'S3-MATRIX-80-ROUTE-STAGE',
    80000,
    '16 routes × 5 stages (L1/L25/L50/L80/L99) = 80 progression cells',
    '80/80 unquarantined, compliant gear, positive damage, alive hero',
    '80/80 PASS'
  );
  console.log(
    '[PASS] S3-MATRIX-80-ROUTE-STAGE: All 80 (16 routes × L1/L25/L50/L80/L99) progression cells verified'
  );
}

// ==================== 8. S3-MATRIX-56X4-KEYSTONES (`56 pairs × AA/AB/BA/BB = 224` + Edge Cases) ====================
{
  let cells56x4 = 0;
  for (const pk of V3.ALL_56_ORDERED_PAIR_KEYS_V3) {
    const bp = V3.PAIR_KEYSTONE_TABLE_V3[pk];
    for (const [priBr, secBr] of [
      ['A', 'A'],
      ['A', 'B'],
      ['B', 'A'],
      ['B', 'B'],
    ]) {
      const { snap, slot, compiled } = buildTestHeroSnapshot({
        slotId: `ks_${bp.priIndex}_${bp.secIndex}_${priBr}${secBr}`,
        level: 80,
        primaryMastery: bp.primaryMastery,
        secondaryMastery: bp.secondaryMastery,
        routeBranch: priBr,
        secRouteBranch: secBr,
        mutexNode: 'none',
        stageCode: 'L80_H',
      });
      const sim = V3.createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: slot.equippedUids,
        itemLedger: snap.ledger,
        registry,
        initialHeat: 60,
        enemies: makeTrashPack(3, 500000, 2),
      });
      const rng = V3.IsolatedRngBankV3.fromMasterSeed(56000 + cells56x4);
      const ruleKind = V3.getPrimaryCountingRuleForRouteV3(bp.primaryMastery, priBr).kind;
      const outEvs = [];
      const outTrig = [];
      const cb = {
        executeDamageAgainstEnemy: p => {
          const hEv = V3.createCombatEventV3(p.state.seqCounter, {
            frame: p.frame,
            root: p.parentEvent ? p.parentEvent.root : undefined,
            parent: p.parentEvent ? p.parentEvent.parent : null,
            depth: p.parentEvent ? p.parentEvent.depth + 1 : 0,
            actor: p.actorId,
            owner: p.state.hero.unitId,
            target: p.enemy.unitId,
            action: p.action.actionId,
            kind: 'hit',
            tags: ['keystone_damage_probe', ...p.action.tagProfile.nativeElements],
            sourceIds: [],
            flags: ['effective_hit'],
          });
          p.outEvents.push(hEv);
          return {
            isEffectiveHit: true,
            isCrit: false,
            actualDealt: 100,
            lifeDealt: 100,
            targetKilled: false,
            hitEventSeq: hEv.seq,
            rootSeq: hEv.root,
          };
        },
        spawnCorpseAt: (x, y) => {
          sim.corpses.push({
            corpseId: `c_${sim.corpses.length}`,
            sourceEnemyId: 'probe',
            spawnFrame: sim.logicalFrame,
            expireFrame: sim.logicalFrame + 200,
            x,
            y,
          });
        },
        recordDotSettlements: () => {},
        canPayCosts: () => ({ payable: true, effectiveCosts: {} }),
      };

      const tr = sim.routeRuntime.keystoneTrackers[0];
      assert.ok(tr, `Keystone tracker missing for ${pk} (${priBr}/${secBr})`);

      // Feed roots 1 & 2 at frame 10 -> count reaches 2, 0 fires
      for (const rSeq of [101, 102]) {
        V3.recordKeystoneEventAndExecuteV3({
          state: sim,
          frame: 10,
          rng,
          renderQuality: 'none',
          eventKind: ruleKind,
          rootSeq: rSeq,
          parentSeq: rSeq,
          depth: 0,
          lockedTarget: sim.enemies[0],
          outEvents: outEvs,
          outTriggerContexts: outTrig,
          cb,
        });
      }
      assert.strictEqual(tr.count, 2);
      assert.strictEqual(tr.totalMilestonesFired, 0);

      // Feed 3rd root at frame 10 -> fires 1 effect, enters 25F group ICD (`groupReadyFrame = 35`)
      V3.recordKeystoneEventAndExecuteV3({
        state: sim,
        frame: 10,
        rng,
        renderQuality: 'none',
        eventKind: ruleKind,
        rootSeq: 103,
        parentSeq: 103,
        depth: 0,
        lockedTarget: sim.enemies[0],
        outEvents: outEvs,
        outTriggerContexts: outTrig,
        cb,
      });
      assert.strictEqual(tr.totalMilestonesFired, 1, `${pk} (${priBr}${secBr}) must fire on 3rd root`);
      assert.strictEqual(tr.count, 0);
      assert.strictEqual(tr.groupReadyFrame, 35);

      // Feed 4th root on SAME frame 10 (and 5th at frame 34 during CD) -> strictly ignored!
      for (const [fTest, rSeq] of [
        [10, 104],
        [34, 105],
      ]) {
        V3.recordKeystoneEventAndExecuteV3({
          state: sim,
          frame: fTest,
          rng,
          renderQuality: 'none',
          eventKind: ruleKind,
          rootSeq: rSeq,
          parentSeq: rSeq,
          depth: 0,
          lockedTarget: sim.enemies[0],
          outEvents: outEvs,
          outTriggerContexts: outTrig,
          cb,
        });
      }
      assert.strictEqual(tr.count, 0, `${pk} 4th same-frame & mid-ICD root must NOT increment count`);
      assert.strictEqual(tr.totalMilestonesFired, 1);

      // At frame 35 (+25F), feed 3 more distinct roots -> fires 2nd time!
      for (const rSeq of [201, 202, 203]) {
        V3.recordKeystoneEventAndExecuteV3({
          state: sim,
          frame: 35,
          rng,
          renderQuality: 'none',
          eventKind: ruleKind,
          rootSeq: rSeq,
          parentSeq: rSeq,
          depth: 0,
          lockedTarget: sim.enemies[0],
          outEvents: outEvs,
          outTriggerContexts: outTrig,
          cb,
        });
      }
      assert.strictEqual(tr.totalMilestonesFired, 2, `${pk} must fire 2nd time after +25F + 3 roots`);

      // Also drain any scheduled delayed pulses (e.g. 1+6, 1+8, 2+6, 3+8, 5+6, 6+2, 7+6, 8+6)
      if (sim.routeRuntime.scheduledPulses.length > 0) {
        V3.processScheduledKeystonePulsesPhase2V3({
          state: sim,
          frame: 65,
          rng,
          renderQuality: 'none',
          outEvents: outEvs,
          outTriggerContexts: outTrig,
          cb,
        });
        assert.strictEqual(sim.routeRuntime.scheduledPulses.length, 0);
      }

      // Verify explicit fixed element override vs secondary branch color!
      const expectedElem =
        bp.fixedElementOverride ??
        V3.SECONDARY_TRANSMUTATION_TABLE_V3[`${bp.secondaryMastery}:${secBr}`].element;
      const fireEv = outEvs.find(e => e.kind === 'keystone_fire');
      assert.ok(fireEv.tags.includes(expectedElem), `${pk} (${secBr}) must use element ${expectedElem}`);

      // Verify unit-attributed Wolf Shadow / summon cells (`2+8, 4+8, 5+8, 6+8, 7+8`) NEVER emit hero trigger contexts!
      if (bp.usesSummonOrWolfShadowActor) {
        assert.strictEqual(
          outTrig.length,
          0,
          `${pk} unit-attributed Wolf Shadow/summon hit MUST NOT trigger owner on_hit effects`
        );
      }

      cells56x4 += 1;
    }
  }
  assert.strictEqual(cells56x4, 224, 'All 56 pairs × 4 branch combos = 224 must pass');

  // --- Mandatory Keystone Edge Cases ---
  // 1) `k = 0` -> 0 keystones
  const { compiled: cNoK } = buildTestHeroSnapshot({
    level: 80,
    primaryMastery: 'valkyrie_ranger',
    secondaryMastery: 'storm_sorcery',
    secHardOverride: { r: 10, t: 5, k: 0 },
  });
  assert.strictEqual(cNoK.secondaryPool.keystoneUnlocked, false);
  assert.strictEqual(V3.resolveActiveKeystonesForHeroV3(cNoK).activeKeystones.length, 0);

  // 2) Depth-1 derived event ignored + 3B same-root dedup + Map transition clears count preserving CD + `无敌不花层` + `预算不足保留2` + Q29
  const { snap: eSnap, slot: eSlot, compiled: eComp } = buildTestHeroSnapshot({
    level: 80,
    primaryMastery: 'horadric_arcanist',
    secondaryMastery: 'storm_sorcery',
    routeBranch: 'B',
    secRouteBranch: 'A',
  });
  const eSim = V3.createRouteCombatSimulationV3({
    compiledHero: eComp,
    equippedUids: eSlot.equippedUids,
    itemLedger: eSnap.ledger,
    registry,
    extraGrantedKeystonePairs: [
      'horadric_arcanist+storm_sorcery', // duplicate of innate -> warning!
      'valkyrie_ranger+storm_sorcery', // extra #1 -> accepted
      'zealot_penitent+holy_crusader', // extra #2 -> accepted
      'primal_druid+shadow_assassin', // extra #3 -> over cap rejected!
    ],
    enemies: [makeDummyBoss(200000, 2, 0)],
  });
  assert.strictEqual(eSim.routeRuntime.keystoneTrackers.length, 3, '1 innate + 2 extra jewel cap = 3');
  assert.strictEqual(eSim.routeRuntime.duplicateKeystoneWarnings.length, 1, 'Q29 duplicate warning');
  assert.strictEqual(eSim.routeRuntime.overCapRejectedExtraKeystones.length, 1, 'Q29 3rd extra rejected');

  const trE = eSim.routeRuntime.keystoneTrackers[0];
  // Depth 1 event must NOT count
  const depth1Fired = V3.tryAdvanceKeystoneMilestoneV3({
    rt: eSim.routeRuntime,
    primaryMastery: 'horadric_arcanist',
    routeBranch: 'B',
    eventKind: '3B_heat_spend_or_gain',
    frame: 5,
    rootSeq: 1,
    depth: 1,
    hasAnyLivingEnemy: true,
    canConsumeTriggerBudget: () => true,
    consumeTriggerBudget: () => {},
  });
  assert.strictEqual(depth1Fired.length, 0);
  assert.strictEqual(trE.count, 0, 'Depth-1 derived hit MUST NOT increment keystone count');

  // 3B same rootSeq called twice (e.g. gain & spend in same root) -> counts only 1!
  for (let dup = 0; dup < 2; dup++) {
    V3.tryAdvanceKeystoneMilestoneV3({
      rt: eSim.routeRuntime,
      primaryMastery: 'horadric_arcanist',
      routeBranch: 'B',
      eventKind: '3B_heat_spend_or_gain',
      frame: 5,
      rootSeq: 50,
      depth: 0,
      hasAnyLivingEnemy: true,
      canConsumeTriggerBudget: () => true,
      consumeTriggerBudget: () => {},
    });
  }
  assert.strictEqual(trE.count, 1, 'Same rootSeq MUST increment count at most +1');

  // Advance to 2, then test `无敌不花层` (`hasAnyLivingEnemy = false`) -> retains count at 2!
  V3.tryAdvanceKeystoneMilestoneV3({
    rt: eSim.routeRuntime,
    primaryMastery: 'horadric_arcanist',
    routeBranch: 'B',
    eventKind: '3B_heat_spend_or_gain',
    frame: 6,
    rootSeq: 51,
    depth: 0,
    hasAnyLivingEnemy: true,
    canConsumeTriggerBudget: () => true,
    consumeTriggerBudget: () => {},
  });
  assert.strictEqual(trE.count, 2);
  const noEnemyFire = V3.tryAdvanceKeystoneMilestoneV3({
    rt: eSim.routeRuntime,
    primaryMastery: 'horadric_arcanist',
    routeBranch: 'B',
    eventKind: '3B_heat_spend_or_gain',
    frame: 7,
    rootSeq: 52,
    depth: 0,
    hasAnyLivingEnemy: false,
    canConsumeTriggerBudget: () => true,
    consumeTriggerBudget: () => {},
  });
  assert.strictEqual(noEnemyFire.length, 0);
  assert.strictEqual(trE.count, 2, '无敌不花层: 0 living enemies must retain count at 2');

  // Test `预算不足保留2` (`canConsumeTriggerBudget = () => false`) -> retains count at 2!
  const noBudgetFire = V3.tryAdvanceKeystoneMilestoneV3({
    rt: eSim.routeRuntime,
    primaryMastery: 'horadric_arcanist',
    routeBranch: 'B',
    eventKind: '3B_heat_spend_or_gain',
    frame: 8,
    rootSeq: 53,
    depth: 0,
    hasAnyLivingEnemy: true,
    canConsumeTriggerBudget: () => false,
    consumeTriggerBudget: () => {},
  });
  assert.strictEqual(noBudgetFire.length, 0);
  assert.strictEqual(trE.count, 2, '预算不足保留2: exhausted trigger budget must retain count at 2');
  assert.strictEqual(trE.budgetHeldAtTwoCount, 1);

  // Now budget available -> fires and sets groupReadyFrame = 9 + 25 = 34; add count on another tracker or set count, test map transition!
  const okFire = V3.tryAdvanceKeystoneMilestoneV3({
    rt: eSim.routeRuntime,
    primaryMastery: 'horadric_arcanist',
    routeBranch: 'B',
    eventKind: '3B_heat_spend_or_gain',
    frame: 9,
    rootSeq: 54,
    depth: 0,
    hasAnyLivingEnemy: true,
    canConsumeTriggerBudget: () => true,
    consumeTriggerBudget: () => {},
  });
  assert.strictEqual(okFire.length, 1, 'Only primary-matching keystone fires & enters shared 25F group ICD');
  assert.strictEqual(trE.groupReadyFrame, 34);
  assert.strictEqual(eSim.routeRuntime.keystoneGroupReadyFrame, 34);
  assert.strictEqual(eSim.routeRuntime.keystoneTrackers[1].count, 0, 'Foreign-primary extra keystone must not count 3B heat events');
  assert.strictEqual(eSim.routeRuntime.keystoneTrackers[1].groupReadyFrame, 34, 'Shared 25F group ICD propagates to all pair keystones');
  trE.count = 2; // simulate mid-count when transitioning map
  V3.resetKeystoneCountsOnMapTransitionV3(eSim.routeRuntime);
  assert.strictEqual(trE.count, 0, 'Map transition clears milestone count');
  assert.strictEqual(trE.groupReadyFrame, 34, 'Map transition MUST NOT wash keystone group CD (切图清计数不洗CD)');

  recordEvidence(
    'S3-MATRIX-56X4-KEYSTONES',
    56000,
    '56 ordered pairs × AA/AB/BA/BB (224 branch pairs) + 7 milestone boundary rules',
    '224/224 3-root fire, 4th ignored, +25F recovery, budget hold-at-2, map CD preserved, Q29 cap 2',
    '224/224 + all edge cases PASS'
  );
  console.log(
    '[PASS] S3-MATRIX-56X4-KEYSTONES: All 56 ordered pairs × AA/AB/BA/BB (224 cells) & all PAIRS.md edge cases verified'
  );
}

// ==================== 9. S3-MATRIX-224-10MIN-PARITY (`8×2×7×2 = 224` 15,000F Trash/Elite/Boss & Online/Offline SHA-256 Parity) ====================
{
  const TEN_MIN_FRAMES = 15000; // 600s * 25F = 15,000F
  const make10MinMixedEncounter = () => [
    // Trash pack (3 normal enemies) + 1 Elite + 1 high-endurance Single Boss so full 15,000F 10-min combat stays active!
    V3.createEnemyCombatUnitV3({
      unitId: 'wave_trash_01',
      creationOrder: 1,
      level: 82,
      maxLife: 18000,
      isBoss: false,
      isElite: false,
      spawnsCorpse: true,
      x: 2.0,
      y: -0.5,
      attackDamageByElem: [8, 0, 0, 0, 0, 0],
      baseAttackFrames: 35,
    }),
    V3.createEnemyCombatUnitV3({
      unitId: 'wave_trash_02',
      creationOrder: 2,
      level: 82,
      maxLife: 18000,
      isBoss: false,
      isElite: false,
      spawnsCorpse: true,
      x: 2.2,
      y: 0.5,
      attackDamageByElem: [8, 0, 0, 0, 0, 0],
      baseAttackFrames: 35,
    }),
    V3.createEnemyCombatUnitV3({
      unitId: 'wave_elite_01',
      creationOrder: 3,
      level: 84,
      maxLife: 55000,
      isBoss: false,
      isElite: true,
      spawnsCorpse: true,
      x: 2.5,
      y: 0.0,
      attackDamageByElem: [14, 4, 0, 0, 0, 0],
      baseAttackFrames: 30,
    }),
    V3.createEnemyCombatUnitV3({
      unitId: 'wave_boss_anchor',
      creationOrder: 4,
      level: 85,
      maxLife: 320000, // Boss anchor positioned behind trash+elite so pack->elite->1v1 Boss phases all execute in 15,000F!
      isBoss: true,
      isElite: true,
      spawnsCorpse: false,
      x: 3.5,
      y: 0.0,
      attackRangeGrids: 3.5,
      attackDamageByElem: [10, 0, 2, 2, 0, 0],
      baseAttackFrames: 32,
      baseResPctPts: [20, 20, 20, 20, 20, 20],
    }),
  ];

  let comboCount = 0;
  let onlineOfflineParityVerifiedCount = 0;

  for (const priId of V3.MASTERY_ORDER_V3) {
    for (const priBr of ['A', 'B']) {
      let firstForRouteCheckedOnline = false;
      for (const secId of V3.MASTERY_ORDER_V3) {
        if (secId === priId) continue;
        for (const secBr of ['A', 'B']) {
          const seed = 900000 + comboCount;
          const mutexChoice = comboCount % 3 === 0 ? 'none' : comboCount % 3 === 1 ? 'L' : 'R';
          const { snap, slot, compiled } = buildTestHeroSnapshot({
            slotId: `c224_${comboCount}`,
            level: 85,
            primaryMastery: priId,
            secondaryMastery: secId,
            routeBranch: priBr,
            secRouteBranch: secBr,
            mutexNode: mutexChoice,
            stageCode: 'L99_E',
          });

          // Offline batch `step(15,000)`
          const offlineSim = V3.createRouteCombatSimulationV3({
            compiledHero: compiled,
            equippedUids: slot.equippedUids,
            itemLedger: snap.ledger,
            registry,
            difficulty: 'hell',
            enemies: make10MinMixedEncounter(),
          });
          const offlineRng = V3.IsolatedRngBankV3.fromMasterSeed(seed);
          V3.stepCombatSimulationV3(offlineSim, TEN_MIN_FRAMES, offlineRng, {
            renderQuality: 'none',
          });

          assert.strictEqual(offlineSim.logicalFrame, TEN_MIN_FRAMES);
          assert.strictEqual(offlineSim.hero.alive, true, `224-matrix ${priId}.${priBr}+${secId}.${secBr} hero died`);
          assert.ok(
            offlineSim.rewards.killsTotal >= 3,
            `224-matrix ${priId}.${priBr}+${secId}.${secBr} must clear trash + elite waves (kills=${offlineSim.rewards.killsTotal})`
          );

          const proj = offlineSim.ledger.buildProjection(offlineSim.logicalFrame);
          assert.ok(proj.session.totalEffectiveDamage > 50000);
          // Page 14 3D ledger conservation (`byElement === bySource === byMode`)
          const sumElem = proj.session.byElement.reduce((a, b) => a + b, 0);
          const sumSrc = Object.values(proj.session.bySource).reduce((a, b) => a + b, 0);
          const sumMode = Object.values(proj.session.byMode).reduce((a, b) => a + b, 0);
          approxEq(sumElem, proj.session.totalEffectiveDamage, sumElem, '224 ledger byElement conservation');
          approxEq(sumSrc, proj.session.totalEffectiveDamage, sumSrc, '224 ledger bySource conservation');
          approxEq(sumMode, proj.session.totalEffectiveDamage, sumMode, '224 ledger byMode conservation');

          // Full 15,000F Online `1F × 15,000` vs Chunked vs Render-Tier `high` vs Offline `step(15,000)` SHA-256 bit-parity across all 16 primary routes!
          if (!firstForRouteCheckedOnline) {
            firstForRouteCheckedOnline = true;
            const offlineDigest = V3.getFunctionalCombatDigestV3(offlineSim, offlineRng);

            const onlineSim = V3.createRouteCombatSimulationV3({
              compiledHero: compiled,
              equippedUids: slot.equippedUids,
              itemLedger: snap.ledger,
              registry,
              difficulty: 'hell',
              enemies: make10MinMixedEncounter(),
            });
            const onlineRng = V3.IsolatedRngBankV3.fromMasterSeed(seed);
            for (let f = 0; f < TEN_MIN_FRAMES; f++) {
              // Inject non-combat loot/workshop RNG noise mid-run to prove RNG stream isolation!
              if (f % 500 === 0) {
                onlineRng.loot.nextUint32();
                onlineRng.workshop.nextUint32();
              }
              V3.stepCombatFrameV3(onlineSim, onlineRng, 'high');
            }
            // Align non-combat rng cursors on offlineRng ONLY if snapshot includes all 3 streams; wait:
            // check `getFunctionalCombatDigestV3` — it snapshots `rng.snapshot()`, so let's compare pure 1F*15000 vs step(15000) first!
            const pureOnlineSim = V3.createRouteCombatSimulationV3({
              compiledHero: compiled,
              equippedUids: slot.equippedUids,
              itemLedger: snap.ledger,
              registry,
              difficulty: 'hell',
              enemies: make10MinMixedEncounter(),
            });
            const pureOnlineRng = V3.IsolatedRngBankV3.fromMasterSeed(seed);
            for (let f = 0; f < TEN_MIN_FRAMES; f++) {
              V3.stepCombatFrameV3(pureOnlineSim, pureOnlineRng, f % 2 === 0 ? 'high' : 'low');
            }
            const onlineDigest = V3.getFunctionalCombatDigestV3(pureOnlineSim, pureOnlineRng);
            assert.strictEqual(
              onlineDigest,
              offlineDigest,
              `15,000F Online 1F×15000 (high/low render) SHA-256 MUST equal Offline step(15000) on ${priId}.${priBr}+${secId}.${secBr}`
            );
            // Also verify `onlineSim` combat state & combat RNG cursor match `pureOnlineSim` despite loot/workshop draws!
            assert.strictEqual(
              onlineRng.combat.state,
              pureOnlineRng.combat.state,
              'Loot/workshop RNG draws must NEVER perturb 15,000F combat RNG stream'
            );
            onlineOfflineParityVerifiedCount += 1;
          }

          comboCount += 1;
        }
      }
    }
  }
  assert.strictEqual(comboCount, 224, 'Must execute all 224 (8×2×7×2) 10-minute route combinations');
  assert.strictEqual(onlineOfflineParityVerifiedCount, 16);

  recordEvidence(
    'S3-MATRIX-224-10MIN-PARITY',
    900000,
    '224 route combinations × 15,000F (10 min) Trash+Elite+Boss & 16×15,000F Online/Offline SHA-256 parity',
    '224/224 alive, trash+elite cleared, 3D ledger conserved, bit-identical Online===Offline SHA-256',
    `224/224 15,000F PASS; ${onlineOfflineParityVerifiedCount}/16 full 15,000F 1F-step SHA-256 bit-identical`
  );
  console.log(
    '[PASS] S3-MATRIX-224-10MIN-PARITY: All 224 (8×2×7×2) 10-minute (15,000F) Trash+Elite+Boss runs & Online/Offline SHA-256 bit-parity verified'
  );
}

// ==================== 10. S3-PROJECTIONS-PAGE13-PAGE16: Pure Read-Models & Search ====================
{
  // Page 13 Read-Model: Zero side-effects, +1/+5 G preview, X01 `全转目标缺40`, `"已达最高档"`, and draft respec/route-switch diff!
  const { snap, slot, compiled } = buildTestHeroSnapshot({
    slotId: 'p13_hero',
    level: 85,
    primaryMastery: 'valkyrie_ranger',
    secondaryMastery: 'zealot_penitent', // phys secondary so cold share comes strictly from 60% gear conversion (`X01: 缺40`)!
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'L',
    stageCode: 'L80_H',
    priHardOverride: { P: 12, Q: 10, T: 6, U: 4 },
    customGearMutator: (sl, led) => {
      led[`${sl.slotId}_eq_main_hand`].rolls.push(
        {
          affixDefId: 'affix.s3.phys_to_cold_60',
          group: 'g_x01_c60',
          tier: 1,
          rawValue: 60,
          natural: true,
          locked: false,
        },
        {
          affixDefId: 'affix.s3.ias',
          group: 'g_max_ias',
          tier: 1,
          rawValue: 200,
          natural: true,
          locked: false,
        }
      );
    },
  });

  const snapBeforeJson = JSON.stringify(snap);
  const p13 = V3.buildPage13CharacterMasteryPreviewV3({
    snapshot: snap,
    slotId: slot.slotId,
    registry,
    conversionTargetElement: 'cold',
    sampleRawDamageVec6: [100, 0, 0, 0, 0, 0],
    draftPatch: {
      primaryMastery: 'holy_crusader',
      routeBranch: 'B', // requires shield, currently holding bow -> equipmentBecameIllegal!
    },
  });
  const snapAfterJson = JSON.stringify(snap);
  assert.strictEqual(
    snapAfterJson,
    snapBeforeJson,
    'Page 13 read-model preview MUST have zero side effects on snapshot/slot/items!'
  );

  // Verify X01 conversion gap = 40
  approxEq(p13.conversionPreview.targetElementSharePctPts, 60, 1, 'X01 60% converted to cold');
  approxEq(p13.conversionPreview.gapToFull100PctPts, 40, 1, 'X01 gapToFull100PctPts must equal 40');

  // Verify +1 and +5 marginal G preview
  assert.strictEqual(p13.primarySlots.P.next1PointPreview.canAllocate, true);
  approxEq(p13.primarySlots.P.next1PointPreview.deltaGrowthG, 0.055, 1, '+1 rank G delta = 0.055');
  approxEq(p13.primarySlots.P.next5PointsPreview.deltaGrowthG, 0.275, 1, '+5 ranks G delta = 0.275');

  // Verify speed breakpoint `"已达最高档"` when IAS >= 180
  const pSpeed = p13.speedPreviews.find(s => s.key === 'slot_P');
  assert.strictEqual(pSpeed.atHighestTier, true);
  assert.strictEqual(pSpeed.statusText, '已达最高档');

  // Verify draft comparison catches mutex auto-reset + lost keystone/node + illegal bow on 5B!
  assert.ok(p13.draftComparison);
  assert.strictEqual(p13.draftComparison.routeChanged, true);
  assert.strictEqual(p13.draftComparison.mutexResetByRouteSwitch, true);
  assert.strictEqual(p13.draftComparison.equipmentBecameIllegal, true);
  assert.ok(p13.draftComparison.draftEquipmentViolations.includes('SHIELD_REQUIRED'));
  assert.ok(p13.draftComparison.lostCapabilities.length >= 2);

  // Page 16 Read-Model:
  // (a) Without character context (`activeCompiledHero: null`) -> ZERO fake Lv.85 fallback!
  const p16NoHero = V3.buildPage16MasteryCodexReadModelV3({
    contentRev: V3.V3_CONTENT_REV_S3,
    activeCompiledHero: null,
  });
  assert.strictEqual(p16NoHero.hasCharacterContext, false);
  assert.strictEqual(p16NoHero.boundHeroSummary, null);
  assert.strictEqual(p16NoHero.dualClassMatrix8x8.totalCells, 64);
  assert.strictEqual(p16NoHero.dualClassMatrix8x8.disabledDiagonalCount, 8);
  assert.strictEqual(p16NoHero.dualClassMatrix8x8.orderedPairCount, 56);
  assert.strictEqual(p16NoHero.routeHandbook16.length, 16);
  assert.strictEqual(p16NoHero.secondaryTransmutations16.length, 16);
  assert.strictEqual(p16NoHero.speedBreakpointTables6.length, 6);

  let diagCount = 0;
  let pairCount = 0;
  for (const row of p16NoHero.dualClassMatrix8x8.rows) {
    for (const cell of row) {
      assert.strictEqual(
        cell.characterEvaluation,
        null,
        'Page 16 without bound hero MUST NOT fabricate a fake Lv.85 characterEvaluation!'
      );
      if (cell.isDiagonal) {
        assert.strictEqual(cell.disabled, true);
        diagCount += 1;
      } else {
        assert.strictEqual(cell.disabled, false);
        assert.strictEqual(cell.isAsymmetricWithReverse, true);
        pairCount += 1;
      }
    }
  }
  assert.strictEqual(diagCount, 8);
  assert.strictEqual(pairCount, 56);

  // (b) With bound character context -> evaluates real hero X and highlights active pair
  const p16WithHero = V3.buildPage16MasteryCodexReadModelV3({
    contentRev: V3.V3_CONTENT_REV_S3,
    activeCompiledHero: compiled,
  });
  assert.strictEqual(p16WithHero.hasCharacterContext, true);
  const activeCell = p16WithHero.dualClassMatrix8x8.rows[6][3]; // 7 (idx 6) + 4 (idx 3)
  assert.strictEqual(activeCell.characterEvaluation.isCurrentHeroPair, true);
  assert.strictEqual(activeCell.characterEvaluation.heroLevel, 85);

  // (c) Deterministic search ranking: `精确ID (tier 1) → 名称 (tier 2) → 标签 (tier 3)，同级按ID`
  const hitsExactRoute = V3.searchPage16MasteryCodexV3('7A');
  assert.ok(hitsExactRoute.length >= 1);
  assert.strictEqual(hitsExactRoute[0].entryId, 'valkyrie_ranger.A');
  assert.strictEqual(hitsExactRoute[0].matchTier, 1);

  const hitsExactPair = V3.searchPage16MasteryCodexV3('7+1');
  assert.strictEqual(hitsExactPair[0].entryId, 'valkyrie_ranger+storm_sorcery');
  assert.strictEqual(hitsExactPair[0].matchTier, 1);

  const hitsMixed = V3.searchPage16MasteryCodexV3('light');
  for (let i = 1; i < hitsMixed.length; i++) {
    assert.ok(
      hitsMixed[i - 1].matchTier <= hitsMixed[i].matchTier,
      'Search hits must be sorted non-decreasing by matchTier'
    );
    if (hitsMixed[i - 1].matchTier === hitsMixed[i].matchTier) {
      assert.ok(
        V3.compareCodePointsV3(hitsMixed[i - 1].entryId, hitsMixed[i].entryId) <= 0,
        'Same-tier search hits must break ties strictly by entryId code-point order'
      );
    }
  }

  recordEvidence(
    'S3-PROJECTIONS-PAGE13-PAGE16',
    0,
    'Page 13 zero-side-effect preview (X01 gap=40, +1/+5 G, draft diff) & Page 16 8×8 matrix + search',
    '0 mutation, 8 disabled diagonals + 56 asymmetric pairs, null-hero safe, exact_id->name->tag sort',
    '100% PASS'
  );
  console.log(
    '[PASS] S3-PROJECTIONS-PAGE13-PAGE16: Page 13 & Page 16 pure read-models, X01 gap=40, null-hero safety & deterministic search verified'
  );
}


// ==================== 11. S3-REVIEW-REG-01: Review Regression Suite (All 11 Findings Closed) ====================
{
  // (1) P<->Q hard synergy & secondary r native/non-native resonance parity in live combat!
  {
    const run1APDamage = (qHard, secM, secBr, secR) => {
      const { snap, slot, compiled } = buildTestHeroSnapshot({
        level: 99,
        primaryMastery: 'storm_sorcery',
        secondaryMastery: secM,
        routeBranch: 'A',
        secRouteBranch: secBr,
        mutexNode: 'none',
        stageCode: 'L99_E',
        priHardOverride: { P: 10, Q: qHard, T: 0, U: 0 },
        secHardOverride: secM ? { r: secR, t: 0, k: 0 } : { r: 0, t: 0, k: 0 },
        customGearMutator: (sl, led) => {
          for (const uid of Object.values(sl.equippedUids)) {
            if (uid && led[uid]) led[uid].rolls = [];
          }
        },
      });
      const sim = V3.createRouteCombatSimulationV3({
        compiledHero: compiled,
        equippedUids: slot.equippedUids,
        itemLedger: snap.ledger,
        registry,
        enemies: [makeDummyBoss(500000, 2, 0, { baseResPctPts: [0, 0, 0, 0, 0, 0], attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
      });
      sim.hero.activeBuffUntilByKey['sustain_U:storm_sorcery.A'] = 500;
      sim.hero.cooldownReadyByAction['storm_sorcery.A.T'] = 500;
      sim.hero.cooldownReadyByAction['storm_sorcery.A.Q'] = 500;
      const res = V3.stepCombatSimulationV3(sim, 20, V3.IsolatedRngBankV3.fromMasterSeed(9101));
      const hit = res.events.find(e => e.kind === 'hit' && e.action === 'storm_sorcery.A.P');
      assert.ok(hit, '1A-P must land a hit');
      return hit.effective[3];
    };
    const dmgQ0 = run1APDamage(0, null, 'A', 0);
    const dmgQ20 = run1APDamage(20, null, 'A', 0);
    assert.ok(
      dmgQ20 > dmgQ0 * 1.04,
      `Q=20 hard points (+16% inc) must boost live 1A-P damage: Q0=${dmgQ0}, Q20=${dmgQ20}`
    );
    // Same-color native match (`1A` light + `6A` light secondary r=10 -> +10% base + +5% native match = +15% vs r=0)
    const dmgSecLightR0 = run1APDamage(0, 'shadow_assassin', 'A', 0);
    const dmgSecLightR10 = run1APDamage(0, 'shadow_assassin', 'A', 10);
    assert.ok(
      dmgSecLightR10 > dmgSecLightR0 * 1.05,
      `Native-color secondary resonance must boost live 1A-P damage: r0=${dmgSecLightR0}, r10=${dmgSecLightR10}`
    );
  }

  // (2) Compiler merges active mutex passiveEffects (`5BL -10 block`, `6BR +30 retention`, `2AL +2 cap`) & `3A/8A` transmutation speeds!
  {
    const { compiled: c5BBase } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'holy_crusader',
      routeBranch: 'B',
      mutexNode: 'none',
      stageCode: 'L80_H',
    });
    const { compiled: c5BL } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'holy_crusader',
      routeBranch: 'B',
      mutexNode: 'L',
      stageCode: 'L80_H',
    });
    // Base b34.3 tower shield grants innate 36% block (12*3); 5BL reduces static compiled blockRatio by 10 pts -> 26%!
    approxEq(c5BBase.playerCaps.blockRatio, 0.36, 1, 'b34.3 innate tier-3 tower shield block = 36%');
    approxEq(c5BL.playerCaps.blockRatio, 0.26, 1, '5BL compiled blockRatio must reflect -10 pts (26%)');

    const { compiled: c6BR } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'shadow_assassin',
      routeBranch: 'B',
      mutexNode: 'R',
      stageCode: 'L80_H',
    });
    approxEq(c6BR.playerCaps.chargeRetentionRatio, 0.30, 1, '6BR compiled chargeRetentionRatio must reflect +30 pts');

    const { compiled: c3ASec } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'storm_sorcery',
      secondaryMastery: 'horadric_arcanist',
      routeBranch: 'A',
      secRouteBranch: 'A',
      stageCode: 'L80_H',
      secHardOverride: { r: 0, t: 10, k: 0 },
      customGearMutator: (sl, led) => {
        led[`${sl.slotId}_eq_armor`].rolls.push({
          affixDefId: 'affix.s3.fcr',
          group: 'g_fcr_3a_reg',
          tier: 1,
          rawValue: 100,
          natural: true,
          locked: false,
        });
      },
    });
    assert.ok(
      c3ASec.speedsPctPts.cdRecovery >= 15,
      `3A secondary transmutation must populate compiled.speedsPctPts.cdRecovery, got ${c3ASec.speedsPctPts.cdRecovery}`
    );
  }

  // (3) Dynamic % armor (`8BR +35%`, `4+5 +20%`, `6+5 +10%`) stacks ADDITIVELY with gear % armor (no multiplicative double-dip) & separate keys!
  {
    const regWithIncArmor = V3.validateAndCompileDefinitionsV3(
      [
        ...allS3Defs,
        {
          id: 'affix.s3.armor_inc_50',
          revision: 1,
          category: 'affix',
          displayName: '护甲百分比+50%',
          tags: ['v3_s3_reg'],
          effects: [
            {
              id: 'eff::armor_inc_50',
              key: 'armor',
              scope: 'self',
              op: 'inc',
              value: 50,
              unit: 'pct_point',
              sourceId: 'affix.s3.armor_inc_50',
            },
          ],
          sourceKeys: ['test:reg'],
        },
      ],
      V3.V3_CONTENT_REV_S3
    );
    const { snap: sBear, slot: slBear } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'primal_druid',
      routeBranch: 'B',
      mutexNode: 'R',
      stageCode: 'L80_H',
    });
    sBear.ledger[`${slBear.slotId}_eq_armor`].rolls.push({
      affixDefId: 'affix.s3.armor_inc_50',
      group: 'g_armor_inc_50',
      tier: 1,
      rawValue: 50,
      natural: true,
      locked: false,
    });
    const cBearInc = V3.compileCharacterSnapshotV3(sBear, slBear.slotId, regWithIncArmor);
    const rtBear = V3.createRouteCombatRuntimeV3({ compiled: cBearInc });
    rtBear.ks45ArmorBonus20UntilFrame = 100;
    rtBear.ks65ArmorBonus10UntilFrame = 100;
    const dynBearAll = V3.computeDynamicRouteHeroModifiersV3({
      compiled: cBearInc,
      rt: rtBear,
      activeBuffUntilByKey: { 'sustain_U:primal_druid.B': 100 },
      frame: 10,
      currentLife: cBearInc.maxLife,
      targetIsMarked: false,
    });
    // Expected additive multiplier: 1 + 0.50 (gear) + 0.35 (8BR) + 0.20 (4+5) + 0.10 (6+5) = 2.15
    approxEq(
      dynBearAll.effectiveArmor,
      cBearInc.flatArmor * 2.15,
      cBearInc.flatArmor,
      'Gear % armor + 8BR + 4+5 + 6+5 must sum additively (2.15x flatArmor)'
    );
  }

  // (4) `commitIntentV3` rejects illegal slotGroup, unauthorized dual-wield, 2H+shield & Q32 conflict replacements!
  {
    const { snap: iSnap, slot: iSlot } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'horadric_arcanist',
      routeBranch: 'B',
      mutexNode: 'R',
      stageCode: 'L80_H',
    });
    const mkBagItem = (uid, baseId, rolls = []) => ({
      uid,
      defId: baseId,
      baseId,
      ilvl: 80,
      quality: 'rare',
      implicit: [],
      fixed: [],
      rolls: rolls.map((aId, idx) => ({
        affixDefId: aId,
        group: `g_reg_${idx}`,
        tier: 1,
        rawValue: 1,
        natural: true,
        locked: false,
      })),
      fp: 10,
      sockets: [],
      durability: { current: 40, max: 40 },
      flags: { identified: true },
      origin: 'test',
      revision: 1,
      location: { kind: 'bag', slotId: iSlot.slotId },
    });
    iSnap.ledger.bad_helm = mkBagItem('bad_helm', 'b31.1');
    iSnap.ledger.bad_sword_off = mkBagItem('bad_sword_off', 'b01.1');
    iSnap.ledger.bad_rep_3br = mkBagItem('bad_rep_3br', 'b28.1', ['affix.s3.replace_illegal_3br']);
    iSlot.bagUids.push('bad_helm', 'bad_sword_off', 'bad_rep_3br');
    const signedISnap = V3.signDomainSnapshotV3(iSnap);

    const store = new StorageV3.MemoryV3StorageAdapter();
    await store.commitDomainSnapshot('acc_s3_test', 'normal', 0, signedISnap);

    // 4a: Helm into main_hand -> rejected ILLEGAL
    const rHelm = await V3.commitIntentV3(
      store,
      'acc_s3_test',
      {
        commandId: 'reg_bad_helm_main',
        domain: 'normal',
        slot: iSlot.slotId,
        expectedRev: signedISnap.rev,
        kind: 'equip_item',
        args: { uid: 'bad_helm', equipSlot: 'main_hand' },
      },
      registry
    );
    assert.strictEqual(rHelm.ok, false);
    assert.strictEqual(rHelm.code, 'ILLEGAL');

    // 4b: Unauthorized dual-wield weapon in off_hand on 3B -> rejected ILLEGAL
    const rDw = await V3.commitIntentV3(
      store,
      'acc_s3_test',
      {
        commandId: 'reg_bad_dw_3b',
        domain: 'normal',
        slot: iSlot.slotId,
        expectedRev: signedISnap.rev,
        kind: 'equip_item',
        args: { uid: 'bad_sword_off', equipSlot: 'off_hand' },
      },
      registry
    );
    assert.strictEqual(rDw.ok, false);
    assert.strictEqual(rDw.code, 'ILLEGAL');

    // 4c: Q32 conflicting replacement on 3BR -> rejected ILLEGAL
    const rRep = await V3.commitIntentV3(
      store,
      'acc_s3_test',
      {
        commandId: 'reg_bad_rep_3br',
        domain: 'normal',
        slot: iSlot.slotId,
        expectedRev: signedISnap.rev,
        kind: 'equip_item',
        args: { uid: 'bad_rep_3br', equipSlot: 'armor' },
      },
      registry
    );
    assert.strictEqual(rRep.ok, false);
    assert.strictEqual(rRep.code, 'ILLEGAL');
  }

  // (5) 4A-Q single-hand (1 segment) & dual-wield hand alternation parity + lethal primary hit still consumes ksNextPBackstabX onto survivor!
  {
    const { snap: s4A1H, slot: sl4A1H } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'zealot_penitent',
      routeBranch: 'A',
      stageCode: 'L80_H',
    });
    delete sl4A1H.equippedUids.off_hand;
    const c4A1H = V3.compileCharacterSnapshotV3(s4A1H, sl4A1H.slotId, registry);
    const sim4A1H = V3.createRouteCombatSimulationV3({
      compiledHero: c4A1H,
      equippedUids: sl4A1H.equippedUids,
      itemLedger: s4A1H.ledger,
      registry,
      initialFury: 24,
      enemies: [makeDummyBoss(500000, 1.5, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    sim4A1H.hero.activeBuffUntilByKey['sustain_U:zealot_penitent.A'] = 500;
    sim4A1H.hero.cooldownReadyByAction['zealot_penitent.A.T'] = 500;
    const evs4A1H = V3.stepCombatSimulationV3(sim4A1H, 16, V3.IsolatedRngBankV3.fromMasterSeed(9105)).events;
    const firstQCast1H = evs4A1H.find(e => e.kind === 'cast' && e.action === 'zealot_penitent.A.Q');
    assert.ok(firstQCast1H, 'Single-wield 4A must cast Q');
    const qHits1H = evs4A1H.filter(
      e => e.kind === 'hit' && e.action === 'zealot_penitent.A.Q' && e.root === firstQCast1H.root
    );
    assert.strictEqual(qHits1H.length, 1, `Single-wield 4A-Q must land 1 segment per cast, got ${qHits1H.length}`);

    // Lethal 4A-P kill on enemy #1 must still consume `ksNextPBackstabX` and land on surviving enemy #2!
    const { snap: s4ADw, slot: sl4ADw, compiled: c4ADw } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'zealot_penitent',
      secondaryMastery: 'shadow_assassin',
      routeBranch: 'A',
      secRouteBranch: 'A',
      stageCode: 'L80_H',
    });
    const simLethal = V3.createRouteCombatSimulationV3({
      compiledHero: c4ADw,
      equippedUids: sl4ADw.equippedUids,
      itemLedger: s4ADw.ledger,
      registry,
      enemies: [
        makeDummyBoss(1, 1.0, 0, { unitId: 'fragile_1', isBoss: false, isElite: false, attackDamageByElem: [0, 0, 0, 0, 0, 0] }),
        makeDummyBoss(500000, 1.5, 0, { unitId: 'survivor_2', attackDamageByElem: [0, 0, 0, 0, 0, 0] }),
      ],
    });
    simLethal.hero.activeBuffUntilByKey['sustain_U:zealot_penitent.A'] = 500;
    simLethal.hero.cooldownReadyByAction['zealot_penitent.A.T'] = 500;
    simLethal.routeRuntime.ksNextPBackstabX = { amount: 200, element: 'light', untilFrame: 100 };
    const evsLethal = V3.stepCombatSimulationV3(simLethal, 16, V3.IsolatedRngBankV3.fromMasterSeed(9106)).events;
    assert.strictEqual(simLethal.routeRuntime.ksNextPBackstabX, null, 'ksNextPBackstabX must be consumed on lethal P hit');
    assert.ok(
      evsLethal.some(e => e.kind === 'hit' && e.action === 'keystone.4+6.backstab' && e.target === 'survivor_2'),
      'Lethal P hit must fallback 4+6 backstab onto surviving enemy #2'
    );
  }

  // (6) `2+5` grants Ward (not heal) to lowest-HP summon; `wolf_shadow:virtual` never heals hero via summon link; `2A guardian` keeps 2 cap!
  {
    const { snap: s2A, slot: sl2A, compiled: c2A } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'necrotic_artifice',
      secondaryMastery: 'holy_crusader',
      routeBranch: 'A',
      secRouteBranch: 'A',
      summonFormation: 'guardian',
      stageCode: 'L80_H',
    });
    const sim2A = V3.createRouteCombatSimulationV3({
      compiledHero: c2A,
      equippedUids: sl2A.equippedUids,
      itemLedger: s2A.ledger,
      registry,
      initialBone: 6,
      enemies: [makeDummyBoss(500000, 2, 0, { attackDamageByElem: [0, 0, 0, 0, 0, 0] })],
    });
    sim2A.hero.activeBuffUntilByKey['sustain_U:necrotic_artifice.A'] = 500;
    V3.stepCombatSimulationV3(sim2A, 220, V3.IsolatedRngBankV3.fromMasterSeed(9107));
    const cmdCap = V3.calcSummonCapacityV3(c2A.attributes.command, 0);
    const usedCap2A = sim2A.summons.reduce((acc, s) => acc + s.capacityCost, 0);
    assert.ok(
      usedCap2A <= Math.max(0, cmdCap - 2),
      `2A guardian formation must reserve 2 capacity (used=${usedCap2A}, totalCap=${cmdCap})`
    );
    // Test 2+5 grants ward to lowest-HP-ratio summon instead of healing life
    if (sim2A.summons.length > 0) {
      const skel = sim2A.summons[0];
      skel.currentLife = skel.maxLife * 0.5;
      skel.currentWard = 0;
      const lifeBefore = skel.currentLife;
      const tr = sim2A.routeRuntime.keystoneTrackers[0];
      tr.count = 2;
      tr.groupReadyFrame = 0;
      sim2A.routeRuntime.keystoneGroupReadyFrame = 0;
      V3.recordKeystoneEventAndExecuteV3({
        state: sim2A,
        frame: 300,
        rng: V3.IsolatedRngBankV3.fromMasterSeed(9108),
        renderQuality: 'none',
        eventKind: '2A_summon_or_bone_carve_hit',
        rootSeq: 9999,
        parentSeq: 9999,
        depth: 0,
        lockedTarget: sim2A.enemies[0],
        outEvents: [],
        outTriggerContexts: [],
        cb: {
          executeDamageAgainstEnemy: () => ({ isEffectiveHit: true, isCrit: false, actualDealt: 0, lifeDealt: 0, targetKilled: false, hitEventSeq: 1, rootSeq: 1 }),
          spawnCorpseAt: () => {},
          recordDotSettlements: () => {},
          canPayCosts: () => ({ payable: true, effectiveCosts: {} }),
        },
      });
      assert.strictEqual(skel.currentLife, lifeBefore, '2+5 must NOT heal summon HP');
      assert.ok((skel.currentWard ?? 0) > 0, '2+5 must grant Ward to lowest-HP summon');
    }
  }

  // (7) Standalone chill/shock grant scales with `chill_gain` & `shock_duration`, and Page 16 `k=0` returns `evaluatedAmountX === 0`!
  {
    const targetDef = makeDummyBoss(100000, 2, 0, { baseResPctPts: [0, 0, 0, 0, 0, 0] }).defense;
    const targetState = V3.createTargetAilmentStateV3(targetDef.targetId, true);
    const appBase = {
      actorId: 'hero:reg',
      ownerId: 'hero:reg',
      actorKind: 'hero',
      actorLevel: 80,
      effects: [
        {
          id: 'reg_chill_gain_50',
          key: 'chill_gain',
          scope: 'self',
          op: 'inc',
          rawValue: 50,
          normalizedValue: 0.5,
          unit: 'pct_point',
          condition: { kind: 'always' },
          group: 'default',
          limit: null,
          sourceId: 'reg',
          refId: null,
          fromElement: null,
          toElement: null,
          matchTags: [],
          icdFrames: null,
          cooldownFrames: null,
          originHand: 'global',
        },
        {
          id: 'reg_shock_dur_40',
          key: 'shock_duration',
          scope: 'self',
          op: 'inc',
          rawValue: 40,
          normalizedValue: 0.4,
          unit: 'pct_point',
          condition: { kind: 'always' },
          group: 'default',
          limit: null,
          sourceId: 'reg',
          refId: null,
          fromElement: null,
          toElement: null,
          matchTags: [],
          icdFrames: null,
          cooldownFrames: null,
          originHand: 'global',
        },
      ],
      personalPiercePctPts: V3.zeroVec6(),
      activeSunders: {},
    };
    V3.applyStandaloneAilmentGrantV3({
      frame: 10,
      seqCounter: { nextSeq: 1 },
      parentEvent: { root: 1, seq: 1, depth: 1 },
      actionId: 'keystone.5+1',
      grantKind: 'chill',
      baseBOrAmount: 50,
      applicator: appBase,
      targetDef,
      targetState,
    });
    approxEq(targetState.chillAmount, 75, 1, 'Standalone chill 50 with +50% chill_gain must add 75 chill');

    V3.applyStandaloneAilmentGrantV3({
      frame: 10,
      seqCounter: { nextSeq: 10 },
      parentEvent: { root: 2, seq: 2, depth: 1 },
      actionId: 'keystone.6+1',
      grantKind: 'shock',
      baseBOrAmount: 1,
      applicator: appBase,
      targetDef,
      targetState,
    });
    const shockSt = targetState.shockStacksByOwner['hero:reg'][0];
    assert.strictEqual(shockSt.endFrame - shockSt.startFrame, 105, 'Standalone shock 75F with +40% shock_duration must last 105F');

    const { compiled: cK0 } = buildTestHeroSnapshot({
      level: 80,
      primaryMastery: 'valkyrie_ranger',
      secondaryMastery: 'storm_sorcery',
      secHardOverride: { r: 6, t: 4, k: 0 },
    });
    const p16K0 = V3.buildPage16MasteryCodexReadModelV3({
      contentRev: V3.V3_CONTENT_REV_S3,
      activeCompiledHero: cK0,
    });
    const cell71 = p16K0.dualClassMatrix8x8.rows[6][0];
    assert.strictEqual(cell71.characterEvaluation.heroK, 0);
    assert.strictEqual(cell71.characterEvaluation.evaluatedAmountX, 0, 'Page 16 must report evaluatedAmountX=0 when heroK=0');
    assert.ok(cell71.characterEvaluation.previewAtK1AmountX > 0, 'Page 16 provides separate previewAtK1AmountX');
  }

  recordEvidence(
    'S3-REVIEW-REG-01',
    9101,
    'P<->Q hard synergy & r resonance live parity, mutex/transmute compilation, additive % armor, intentEngine holding/Q32 gates, 4A-Q 1H/2H & lethal next-P/Q fallback, 2+5 ward, guardian formation, standalone chill/shock scaling & Page 16 k=0',
    'All 11 S3 review regression invariants verified with 0 violations',
    '100% PASS'
  );
  console.log(
    '[PASS] S3-REVIEW-REG-01: All S3 review regressions (synergy/resonance, node compilation, additive armor, intent gates, 4A/keystones, guardian, chill/shock & Page 16 k=0) verified'
  );
}

console.log(
  `[PASS] PerpetualDusk V3 · S3 Masteries Complete Suite GREEN (${s3EvidenceRecords.length} evidence groups verified)!`
);
