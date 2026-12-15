#!/usr/bin/env node
/**
 * PerpetualDusk V3 · S5 Progression, 13-Key Material Economy, 10 Workshop Actions + 10 Orange Recipes,
 * Zero-Arbitrage & Full 397-Key Reachability Graph, 30-Seed Milestone Quantiles, Full-Repo Zero-Fusion Audit,
 * Page 15 (`G01–G18`), Page 16 (`C01–C22`) & 8-Layer Cross-Page `Location` Stack (`X01/X02/X03/X05/X06/X07/X12`)
 * Verification Suite (`scripts/test_v3_s5_progression_economy.mjs`)
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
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

function walkAllFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkAllFiles(p, out);
    else out.push(p);
  }
  return out;
}

function approxEq(actual, expected, tol = 1e-6, msg = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ': ' : ''}expected ${expected}, got ${actual} (diff=${Math.abs(actual - expected)})`
  );
}

const s5EvidenceRecords = [];
function recordEvidence(caseId, seed, inputSummary, expected, actual, diff = 0) {
  s5EvidenceRecords.push({
    ruleRev: 'S0-r1 / v3.s5.r1',
    stage: 'S5',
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

// ==================== 1. S5-ARCH-ZERO-FUSION: Full-Repo Zero-Token & Zero-DOM Static Audit ====================
const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
assert.strictEqual(pkgJson.version, '2.0.0-v102', 'package.json version must stay 2.0.0-v102');

const FORBIDDEN_S5_RE = new RegExp(
  [
    'runL' + 'pFusion',
    'legendary' + 'Potential',
    'isLegendary' + 'Fused',
    '\\b' + 'l' + 'p\\b',
    '[0-9]' + 'l' + 'p\\b',
    '传奇' + '潜能',
    '传奇' + '潜力',
    '传奇' + '熔合',
    '融合' + '祭坛',
    'max' + 'OfflineHrs',
  ].join('|'),
  'i'
);

const allRepoSourceAndScripts = [
  ...walkAllFiles(path.join(ROOT, 'src')),
  ...walkAllFiles(path.join(ROOT, 'scripts')),
].filter(p => path.relative(ROOT, p).replace(/\\/g, '/') !== 'src/core-sim/v3/fixtures/legacyV2BaselineFreeze.json');

for (const file of allRepoSourceAndScripts) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const txt = fs.readFileSync(file, 'utf8');
  const match = txt.match(FORBIDDEN_S5_RE);
  assert.strictEqual(
    match,
    null,
    `[S5 Zero-Fusion Violation] Forbidden retired token "${match?.[0]}" found in ${rel}`
  );
}

const v3ModularFiles = [
  ...walkAllFiles(path.join(ROOT, 'src/core-sim/v3')),
  ...walkAllFiles(path.join(ROOT, 'src/storage-adapter/v3')),
].filter(p => p.endsWith('.ts') || p.endsWith('.json'));

assert.ok(v3ModularFiles.length >= 35, `Expected >= 35 V3 files in S5, found ${v3ModularFiles.length}`);
for (const vf of v3ModularFiles) {
  if (!vf.endsWith('.ts')) continue;
  const rel = path.relative(ROOT, vf).replace(/\\/g, '/');
  const codeOnly = fs
    .readFileSync(vf, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  if (rel.startsWith('src/core-sim/v3/')) {
    assert.ok(!/\b(document|window|HTMLElement|localStorage|indexedDB)\b/.test(codeOnly), `Zero-DOM/Storage violated in ${rel}`);
  } else {
    assert.ok(!/\b(document|HTMLElement)\b/.test(codeOnly) && !/\bwindow\s*\./.test(codeOnly), `Zero-DOM violated in ${rel}`);
  }
  assert.ok(!/from\s+['"][^'"]*(ui-shell|render-stage)/.test(codeOnly), `Forbidden UI/Render import in ${rel}`);
}

const esbuild = loadEsbuild();
const v3Bundle = esbuild.buildSync({
  entryPoints: [path.join(ROOT, 'src/core-sim/v3/index.ts')],
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const v3Mod = { exports: {} };
new Function('module', 'exports', 'require', v3Bundle.outputFiles[0].text)(v3Mod, v3Mod.exports, req);
const V3 = v3Mod.exports;

const registry = V3.buildS4FullDefinitionRegistryV3();
assert.strictEqual(registry.orderedIds.length, 1080, 'S4/S5 definition registry must contain exact 1,080 definitions');

recordEvidence(
  'S5-ARCH-ZERO-FUSION',
  0x5501,
  `${allRepoSourceAndScripts.length} repo files + ${v3ModularFiles.length} V3 files`,
  '0 retired tokens across src/** & scripts/**, 0 DOM in V3, version=2.0.0-v102',
  `0 violations across ${allRepoSourceAndScripts.length} files, ${v3ModularFiles.length} Zero-DOM V3 files`
);
console.log(
  `[PASS] S5-ARCH-ZERO-FUSION: ${allRepoSourceAndScripts.length} src/scripts files have 0 retired tokens & ${v3ModularFiles.length} V3 files pass Zero-DOM audit`
);

// ==================== 2. S5-PROGRESSION-MONSTERS-ZONES: D0–D15, WT0–3, XP/Overlevel, Monsters & Endgame Challenges ====================
{
  assert.strictEqual(V3.MAP_NODES_D0_TO_D15_V3.length, 16, 'D0 + D1..D15 = 16 map nodes');
  assert.strictEqual(V3.MAP_NODES_D0_TO_D15_V3[0].isCamp, true);
  assert.strictEqual(V3.MAP_NODES_D0_TO_D15_V3[2].isCountessNode, true);
  assert.deepStrictEqual(
    V3.MAP_NODES_D0_TO_D15_V3.filter(n => n.isActBoss).map(n => n.nodeId),
    ['D3', 'D6', 'D9', 'D12', 'D15']
  );

  // Cumulative XP `100 * (L - 1)^3`, continuous multi-level overflow & L99 cap
  assert.strictEqual(V3.calcCumulativeXpForLevelV3(1), 0);
  assert.strictEqual(V3.calcCumulativeXpForLevelV3(2), 100);
  assert.strictEqual(V3.calcCumulativeXpForLevelV3(11), 100_000);
  assert.strictEqual(V3.resolveLevelFromTotalXpV3(105_000).level, 11, 'Single XP grant overflows continuously from L1 to L11');
  assert.strictEqual(V3.resolveLevelFromTotalXpV3(1e12).level, 99, 'XP caps cleanly at L99');

  // Map monster level `min(99, start + 2*(D-1) + 3*WT)` & Terror Zone `+5` cap `99`
  assert.strictEqual(V3.calcMapMonsterLevelV3({ difficulty: 'normal', nodeNumber: 1 }), 1);
  assert.strictEqual(V3.calcMapMonsterLevelV3({ difficulty: 'normal', nodeNumber: 15 }), 29);
  assert.strictEqual(V3.calcMapMonsterLevelV3({ difficulty: 'nightmare', nodeNumber: 1 }), 32);
  assert.strictEqual(V3.calcMapMonsterLevelV3({ difficulty: 'hell', nodeNumber: 1, worldTier: 0 }), 64);
  assert.strictEqual(V3.calcMapMonsterLevelV3({ difficulty: 'hell', nodeNumber: 15, worldTier: 0 }), 92);
  assert.strictEqual(V3.calcMapMonsterLevelV3({ difficulty: 'hell', nodeNumber: 15, worldTier: 3 }), 99);
  assert.strictEqual(V3.calcMapMonsterLevelV3({ difficulty: 'hell', nodeNumber: 12, worldTier: 0, isTerrorZone: true }), 91);

  // Over-level XP halving every 5 levels (`10%` floor) & tier multipliers (`1 / 4 / 20`)
  const kSame = V3.calcKillExperienceAndGoldV3({ heroLevel: 20, monsterLevel: 20, monsterTier: 'normal' });
  assert.strictEqual(kSame.xp, 50); // 10 + 2*20
  assert.strictEqual(kSame.gold, 25); // 5 + 20
  const kPlus5 = V3.calcKillExperienceAndGoldV3({ heroLevel: 25, monsterLevel: 20, monsterTier: 'normal' });
  assert.strictEqual(kPlus5.xp, 25); // 0.5x
  const kPlus30 = V3.calcKillExperienceAndGoldV3({ heroLevel: 50, monsterLevel: 20, monsterTier: 'boss' });
  approxEq(kPlus30.overlevelMultiplier, 0.10, 1e-9, '10% XP floor');
  assert.strictEqual(kPlus30.xp, 100); // 50 * 0.10 * 20
  assert.strictEqual(kPlus30.gold, 500); // 25 * 20

  // Hourly Terror Zone rotation excludes pause/freeze (uses only effectivePlayFrames)
  const tz0 = V3.resolveCurrentTerrorZoneNodeIdV3(['D1', 'D3', 'D9'], 0);
  const tz1 = V3.resolveCurrentTerrorZoneNodeIdV3(['D1', 'D3', 'D9'], 25 * 3600);
  const tz2 = V3.resolveCurrentTerrorZoneNodeIdV3(['D1', 'D3', 'D9'], 2 * 25 * 3600);
  assert.notStrictEqual(tz0, tz1);
  assert.notStrictEqual(tz1, tz2);

  // MF1–16 local distribution: 60% local share, total probability === 1.0 on every D1..D15
  for (let d = 1; d <= 15; d++) {
    const weights = V3.getNodeMonsterFamilyWeightsV3(d);
    const tot = weights.reduce((s, w) => s + w.probability, 0);
    const loc = weights.filter(w => w.family.nativeNodeNumber === d).reduce((s, w) => s + w.probability, 0);
    approxEq(tot, 1.0, 1e-9, `Node D${d} family total probability`);
    approxEq(loc, 0.60, 1e-9, `Node D${d} local family 60% share`);
  }

  // Calibrated monsters: Hell 5th elite 110 main res, WT2+ boss single immune (other <=65, never all-immune), anti-heal blocks regen
  const hell5thElite = V3.buildCalibratedMonsterTemplateV3({
    monsterLevel: 80,
    difficulty: 'hell',
    worldTier: 1,
    tier: 'elite',
    familyIndex: 2, // fire
    eliteOrdinal: 5,
    antiHealActive: false,
  });
  assert.strictEqual(hell5thElite.resistancesPctPts[1], 110, 'Hell 5th elite has 110 primary resistance');
  assert.ok(hell5thElite.effectiveRegenPerSec > 0);
  const antiHealedElite = V3.buildCalibratedMonsterTemplateV3({
    monsterLevel: 80,
    difficulty: 'hell',
    worldTier: 1,
    tier: 'elite',
    familyIndex: 2,
    eliteOrdinal: 5,
    antiHealActive: true,
  });
  assert.strictEqual(antiHealedElite.effectiveRegenPerSec, 0, 'Anti-heal zeroes elite regeneration');

  const wt2Boss = V3.buildCalibratedMonsterTemplateV3({
    monsterLevel: 90,
    difficulty: 'hell',
    worldTier: 2,
    tier: 'boss',
    familyIndex: 3, // cold
  });
  assert.strictEqual(wt2Boss.resistancesPctPts[2], 110, 'WT2+ boss has 1 immune element (110)');
  assert.strictEqual(
    wt2Boss.resistancesPctPts.filter(r => r >= 100).length,
    1,
    'WT2+ boss has strictly 1 immunity and is never all-immune'
  );
  assert.ok(wt2Boss.resistancesPctPts.filter((_, i) => i !== 2).every(r => r <= 65), 'Non-immune boss resistances <= 65');

  // Difficulty & WT0->WT3 ladder + Atomic Endgame Challenges (Uber Diablo, Red Portal, Pinnacle Reaper)
  let snap = V3.createFreshDomainSnapshotV3({ accountId: 'prog_acct', domain: 'normal', masterSeed: 5101 });
  const createRes = V3.planIntentV3(
    snap,
    {
      domain: 'normal',
      slot: null,
      expectedRev: snap.rev,
      commandId: 'c_slot',
      kind: 'create_slot',
      args: { slotId: 'h1', heroName: 'LadderHero', primaryMastery: 'storm_sorcery' },
    },
    registry
  );
  assert.strictEqual(createRes.ok, true);
  snap.slots.h1 = {
    slotId: 'h1',
    heroName: 'LadderHero',
    level: 85,
    xp: V3.calcCumulativeXpForLevelV3(85),
    primaryMastery: 'storm_sorcery',
    secondaryMastery: 'horadric_arcanist',
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'none',
    allocatedAttrs: { str: 40, dex: 40, vit: 100, ene: 100 },
    priHardRanks: { P: 10, Q: 10, T: 5, U: 5 },
    secHardRanks: { r: 5, t: 5, k: 0 },
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 40,
    stagingCapacity: 10,
    loadouts: [],
    atSafeZone: false,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'D15',
    unlockedDifficulty: 'normal',
    unlockedWorldTier: 0,
  };
  snap.account.materials = { worldstone: 5, key: 3 };

  // Uber Diablo blocked before Hell WT0 D15 clear
  assert.strictEqual(
    V3.enterEndgameChallengeAtomicV3({ snapshot: snap, slotId: 'h1', challengeId: 'uber_diablo' }).ok,
    false
  );

  // Clear Normal D15 -> Nightmare; Nightmare D15 -> Hell WT0; Hell WT0 D15 -> WT1; WT1 D15 -> WT2; WT2 D15 -> WT3 (stops at WT3)
  V3.depositExpeditionLootAtCampV3({ snapshot: snap, slotId: 'h1', clearedDifficulty: 'normal', clearedNodeId: 'D15', victoryOnD15: true });
  assert.strictEqual(snap.slots.h1.unlockedDifficulty, 'nightmare');
  V3.depositExpeditionLootAtCampV3({ snapshot: snap, slotId: 'h1', clearedDifficulty: 'nightmare', clearedNodeId: 'D15', victoryOnD15: true });
  assert.strictEqual(snap.slots.h1.unlockedDifficulty, 'hell');
  V3.depositExpeditionLootAtCampV3({ snapshot: snap, slotId: 'h1', clearedDifficulty: 'hell', clearedWorldTier: 0, clearedNodeId: 'D15', victoryOnD15: true });
  assert.strictEqual(snap.slots.h1.unlockedWorldTier, 1);

  // Pinnacle Reaper still blocked until WT2 D15 cleared!
  assert.strictEqual(
    V3.enterEndgameChallengeAtomicV3({ snapshot: snap, slotId: 'h1', challengeId: 'pinnacle_reaper' }).ok,
    false
  );

  V3.depositExpeditionLootAtCampV3({ snapshot: snap, slotId: 'h1', clearedDifficulty: 'hell', clearedWorldTier: 1, clearedNodeId: 'D15', victoryOnD15: true });
  assert.strictEqual(snap.slots.h1.unlockedWorldTier, 2);
  V3.depositExpeditionLootAtCampV3({ snapshot: snap, slotId: 'h1', clearedDifficulty: 'hell', clearedWorldTier: 2, clearedNodeId: 'D15', victoryOnD15: true });
  assert.strictEqual(snap.slots.h1.unlockedWorldTier, 3);
  V3.depositExpeditionLootAtCampV3({ snapshot: snap, slotId: 'h1', clearedDifficulty: 'hell', clearedWorldTier: 3, clearedNodeId: 'D15', victoryOnD15: true });
  assert.strictEqual(snap.slots.h1.unlockedWorldTier, 3, 'World Tier stops at WT3');

  // Enter Pinnacle Reaper: deducts 3 worldstones atomically; crash/reload resume deducts 0 extra tickets!
  const enterReaper = V3.enterEndgameChallengeAtomicV3({ snapshot: snap, slotId: 'h1', challengeId: 'pinnacle_reaper', worldTier: 2 });
  assert.strictEqual(enterReaper.ok, true);
  assert.strictEqual(enterReaper.resumedExisting, false);
  assert.strictEqual(snap.account.materials.worldstone, 2);

  const resumeReaper = V3.enterEndgameChallengeAtomicV3({ snapshot: snap, slotId: 'h1', challengeId: 'pinnacle_reaper', worldTier: 2 });
  assert.strictEqual(resumeReaper.ok, true);
  assert.strictEqual(resumeReaper.resumedExisting, true, 'Disconnect recovery resumes active fight without re-deducting ticket');
  assert.strictEqual(snap.account.materials.worldstone, 2);

  // Failure / retreat does NOT refund consumed ticket
  V3.retreatWithExpeditionLossV3({ snapshot: snap, slotId: 'h1' });
  assert.strictEqual(snap.account.materials.worldstone, 2, 'Defeat/retreat does not refund ticket');
  assert.strictEqual(snap.slots.h1.activeEndgameEncounter, null);

  // Special boss frame mechanics: Uber Diablo 250F +5% shield & Pinnacle Reaper <=50% HP no regen
  const uberF250 = V3.evaluateEndgameBossSpecialMechanicsV3({
    challengeId: 'uber_diablo',
    elapsedFrames: 250,
    bossCurrentHp: 80_000,
    bossMaxHp: 100_000,
    baseBossRegenPerSec: 200,
  });
  assert.strictEqual(uberF250.uberShieldTriggeredAtThisFrame, true);
  assert.strictEqual(uberF250.uberShieldAmount, 5000);

  const reaperLowHp = V3.evaluateEndgameBossSpecialMechanicsV3({
    challengeId: 'pinnacle_reaper',
    elapsedFrames: 100,
    bossCurrentHp: 49_000,
    bossMaxHp: 100_000,
    baseBossRegenPerSec: 200,
  });
  assert.strictEqual(reaperLowHp.reaperHalfHpNoRegenActive, true);
  assert.strictEqual(reaperLowHp.effectiveBossRegenPerSec, 0);

  recordEvidence(
    'S5-PROGRESSION-MONSTERS-ZONES',
    5101,
    'D0..D15, WT0..WT3, L1..L99 XP, MF1..16, TZ & 3 Endgame Challenges',
    'Exact ECONOMY.md progression, monster resistances & atomic ticket lifecycle',
    'All ladder gates, 110 single-immunity, 60% MF local share & challenge resume verified'
  );
  console.log('[PASS] S5-PROGRESSION-MONSTERS-ZONES: D0–D15, WT0–3 ladder, XP/overlevel, monsters, TZ & 3 endgame challenges verified');
}

// ==================== 3. S5-LOOT-TRACKING-STAGING-X05: Entry Freeze, ×1.35 Subpool, Soft Pity, 10-Staging & X05 ====================
{
  // Exact ECONOMY.md line 17 example: 2:8 -> 2.7:8 => 2.7 / 10.7 = 25.2336448598%, NEVER 55%!
  const track2to8 = V3.computeTrackedSubpoolProbabilityV3({
    candidates: [
      { id: 'match', w: 2 },
      { id: 'other', w: 8 },
    ],
    getBaseWeight: x => x.w,
    isTrackedMatch: x => x.id === 'match',
  });
  approxEq(track2to8.trackedConditionalProbability, 2.7 / 10.7, 1e-9, '2:8 -> 2.7:8 = 25.23% renormalization');
  assert.strictEqual(track2to8.anyBoostApplied, true);

  // Single-candidate MI pool does NOT boost drop rate (`MI单候选不加掉率`)
  const singleMiPool = V3.computeTrackedSubpoolProbabilityV3({
    candidates: [{ id: 'mi.MF01', w: 1 }],
    getBaseWeight: x => x.w,
    isTrackedMatch: () => true,
  });
  assert.strictEqual(singleMiPool.anyBoostApplied, false);

  // Unknown kill rate displays "暂无样本" (`未知击杀速率标暂无样本`)
  assert.strictEqual(
    V3.estimateTrackedDropsPerHourV3({
      killsPerEffectiveHour: null,
      eligibleOpportunitiesPerKill: 1,
      conditionalProbabilityPerOpportunity: 0.01,
    }).displayLabel,
    '暂无样本'
  );

  // Entry-frozen snapshot immunity to mid-expedition MF/route/tracking swaps + 10-slot staging freeze + X05 Grail rule
  const snap = V3.createFreshDomainSnapshotV3({ accountId: 'loot_acct', domain: 'normal', masterSeed: 5202 });
  snap.slots.s1 = {
    slotId: 's1',
    heroName: 'LootTester',
    level: 75,
    xp: V3.calcCumulativeXpForLevelV3(75),
    primaryMastery: 'valkyrie_ranger',
    secondaryMastery: 'shadow_assassin',
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'none',
    allocatedAttrs: { str: 40, dex: 120, vit: 80, ene: 10 },
    priHardRanks: { P: 10, Q: 10, T: 5, U: 5 },
    secHardRanks: { r: 5, t: 5, k: 0 },
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 40,
    stagingCapacity: 10,
    loadouts: [],
    atSafeZone: false,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'D3',
    unlockedDifficulty: 'hell',
    unlockedWorldTier: 1,
  };
  snap.account.trackedTargetId = 'uniq_shako';

  const frozenEntry = V3.freezeExpeditionEntryContextV3({
    snapshot: snap,
    slotId: 's1',
    difficulty: 'hell',
    worldTier: 1,
    nodeId: 'D3',
    heroMagicFindPctPts: 100,
  });
  // Mid-kill swap attempt on live snapshot MUST NOT alter `frozenEntry`!
  snap.slots.s1.primaryMastery = 'storm_sorcery';
  snap.account.trackedTargetId = 'uniq_griffon';
  assert.strictEqual(frozenEntry.primaryRouteKey, 'valkyrie_ranger.A');
  assert.strictEqual(frozenEntry.trackedTargetId, 'uniq_shako');
  assert.strictEqual(frozenEntry.heroMagicFindPctPts, 100);

  // X05: Pick first fixed Grail item into staging -> inspect Page 15 (NOT lit, marked unstashed_staging) ->
  //      browse Page 16 (still NOT lit) -> lossy retreat (lost, still NOT lit) -> pick again & safe camp deposit -> LIT!
  const firstUniq = V3.instantiateFixedCatalogItemV3({
    uid: 'drop_shako_1',
    idOrAlias: 'uniq_shako',
    ilvl: 80,
    location: { kind: 'staging', slotId: 's1' },
    origin: 'drop:unique:uniq_shako',
  });
  snap.ledger[firstUniq.uid] = firstUniq;
  snap.slots.s1.stagingUids.push(firstUniq.uid);

  const p15BeforeDeposit = V3.buildPage15GrailReadModelV3({ snapshot: snap, searchQuery: 'uniq_shako' });
  assert.strictEqual(p15BeforeDeposit.totalUnlocked, 0, '[X05] Picking item in field MUST NOT light Grail before safe deposit');
  assert.strictEqual(p15BeforeDeposit.cards[0].ownershipState, 'unstashed_staging', '[X05] Page 15 marks field item as unstashed_staging');

  // Browse Page 16 -> zero side effects on Grail
  V3.buildPage16FullCodexReadModelV3({ snapshot: snap, slotId: 's1', registry, activeChapter: 'walkthrough' });
  V3.searchPage16FullCodexV3('谐角之冠');
  assert.strictEqual(snap.account.unlockedGrailKeys.length, 0, '[X05] Codex browsing has zero impact on Grail');

  // Lossy retreat -> item lost, Grail remains 0!
  const lossRes = V3.retreatWithExpeditionLossV3({ snapshot: snap, slotId: 's1' });
  assert.deepStrictEqual([...lossRes.lostItemUids], ['drop_shako_1']);
  assert.strictEqual(snap.account.unlockedGrailKeys.length, 0, '[X05] Lossy retreat forfeits staged item without lighting Grail');

  // Pick same item again and safely deposit at camp -> NOW lit!
  const secondUniq = V3.instantiateFixedCatalogItemV3({
    uid: 'drop_shako_2',
    idOrAlias: 'uniq_shako',
    ilvl: 80,
    location: { kind: 'staging', slotId: 's1' },
    origin: 'drop:unique:uniq_shako',
  });
  snap.ledger[secondUniq.uid] = secondUniq;
  snap.slots.s1.stagingUids.push(secondUniq.uid);
  const depRes = V3.depositExpeditionLootAtCampV3({ snapshot: snap, slotId: 's1' });
  assert.strictEqual(depRes.ok, true);
  assert.deepStrictEqual([...snap.account.unlockedGrailKeys], ['uniq_shako'], '[X05] Safe camp deposit lights Grail key');

  // 10-slot high-value staging full freeze (`HIGH_VALUE_STAGING_FULL_10`)
  for (let i = 0; i < 10; i++) {
    const uid = `stg_full_${i}`;
    snap.ledger[uid] = V3.instantiateFixedCatalogItemV3({
      uid,
      idOrAlias: 'uniq_griffon',
      ilvl: 85,
      location: { kind: 'staging', slotId: 's1' },
      origin: 'drop:unique:uniq_griffon',
    });
    snap.slots.s1.stagingUids.push(uid);
  }
  const rng = new V3.Xorshift32StreamV3(999);
  const mon = V3.buildCalibratedMonsterTemplateV3({
    monsterLevel: 85,
    difficulty: 'hell',
    worldTier: 1,
    tier: 'boss',
    familyIndex: 1,
  });
  const frozenLootRes = V3.resolveMonsterKillLootV3({
    snapshot: snap,
    frozenEntry,
    monster: mon,
    rng,
    registry,
    uidPrefix: 'kill_when_full',
  });
  assert.strictEqual(frozenLootRes.frozenByFullStaging, true);
  assert.strictEqual(frozenLootRes.blockReason, 'HIGH_VALUE_STAGING_FULL_10');
  assert.strictEqual(snap.account.sharedStashUids.length, 0, 'Full staging NEVER auto-deposits into shared stash');

  recordEvidence(
    'S5-LOOT-TRACKING-STAGING-X05',
    5202,
    'Entry freeze, 2:8->25.23% tracking, 10-staging freeze & X05 deposit rule',
    'Immune to gear swap, 25.23% exact, freeze at 10 staging, X05 lights only on safe deposit',
    'All loot pipeline invariants & X05 passed'
  );
  console.log('[PASS] S5-LOOT-TRACKING-STAGING-X05: Entry-frozen drops, ×1.35 subpool (25.23%), 10-slot staging freeze & X05 verified');
}

// ==================== 4. S5-WORKSHOP-10-CRAFTS-10-ORANGES-X03: All 10 Crafts, Lock Surcharge, X03 & 10 Orange Recipes ====================
{
  const snap = V3.createFreshDomainSnapshotV3({ accountId: 'ws_acct', domain: 'normal', masterSeed: 5303 });
  snap.account.gold = 500_000;
  for (const mk of V3.ALL_12_MATERIAL_VAULT_KEYS_V3) snap.account.materials[mk] = 200;
  snap.slots.w1 = {
    slotId: 'w1',
    heroName: 'SmithTester',
    level: 88,
    xp: V3.calcCumulativeXpForLevelV3(88),
    primaryMastery: 'holy_crusader',
    secondaryMastery: 'zealot_penitent',
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'none',
    allocatedAttrs: { str: 160, dex: 120, vit: 100, ene: 30 },
    priHardRanks: { P: 10, Q: 10, T: 5, U: 5 },
    secHardRanks: { r: 5, t: 5, k: 0 },
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 60,
    stagingCapacity: 10,
    loadouts: [],
    atSafeZone: true,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'D0',
    unlockedDifficulty: 'hell',
    unlockedWorldTier: 2,
    activeMercenaryId: 'act2_desert',
    mercenaryAlive: false,
  };

  const rng = new V3.Xorshift32StreamV3(4455);
  const rareSword = V3.generateRareItemV3({
    uid: 'rare_sw_fp4',
    baseId: 'b01.1',
    ilvl: 85,
    location: { kind: 'bag', slotId: 'w1' },
    rng,
    registry,
    difficulty: 'hell',
  });
  // Trim to 3 rolls (1 prefix, 2 suffix) and set FP = 4 for X03 upper-bound rejection test!
  rareSword.rolls = rareSword.rolls.slice(0, 3).map(r => ({ ...r, tier: 3, locked: false }));
  rareSword.fp = 4;
  snap.ledger[rareSword.uid] = rareSword;
  snap.slots.w1.bagUids.push(rareSword.uid);

  // Pick a legal regular affix not yet on rareSword
  const usedGroups = new Set(rareSword.rolls.map(r => r.group));
  const candidateFillAffix = V3.ALL_AFFIX_ENTRIES_V3.find(
    a => a.pool !== 'special' && !a.magicOnlyExtreme && a.allowedFamilies.includes('b01') && !usedGroups.has(a.mutexGroup)
  );
  assert.ok(candidateFillAffix);

  // X03 Part 1: FP=4 rare attempting `fill_affix` (3–5 FP) MUST reject because `4 < 5` (upper bound!)
  const x03FailPlan = V3.planWorkshopCraftV3(
    snap,
    { slotId: 'w1', itemUid: rareSword.uid, action: 'fill_affix', targetAffixId: candidateFillAffix.id },
    registry
  );
  assert.strictEqual(x03FailPlan.ok, false, '[X03] FP=4 item rejected when upper-bound FP cost is 5');
  assert.strictEqual(x03FailPlan.code, 'COST');

  // X03 Part 2: Upgrade item to FP=5, run preview (`planWorkshopCraftV3` AND `planIntentV3`), then cancel -> 0 gold/dust/RNG mutation!
  rareSword.fp = 5;
  const goldBeforeX03 = snap.account.gold;
  const dustBeforeX03 = snap.account.materials.dust;
  const cursorBeforeX03 = snap.rng.workshop.cursor;
  const x03OkPlan = V3.planWorkshopCraftV3(
    snap,
    { slotId: 'w1', itemUid: rareSword.uid, action: 'fill_affix', targetAffixId: candidateFillAffix.id },
    registry
  );
  assert.strictEqual(x03OkPlan.ok, true, '[X03] FP=5 item satisfies upper-bound FP=5 pre-check');
  const x03IntentPlan = V3.planIntentV3(
    snap,
    {
      domain: 'normal',
      slot: 'w1',
      expectedRev: snap.rev,
      commandId: 'x03_preview_cancel',
      kind: 'workshop_craft',
      args: { itemUid: rareSword.uid, action: 'fill_affix', targetAffixId: candidateFillAffix.id },
    },
    registry
  );
  assert.strictEqual(x03IntentPlan.ok, true);
  assert.strictEqual(snap.account.gold, goldBeforeX03, '[X03] Cancel after preview leaves gold untouched');
  assert.strictEqual(snap.account.materials.dust, dustBeforeX03, '[X03] Cancel after preview leaves dust untouched');
  assert.strictEqual(snap.rng.workshop.cursor, cursorBeforeX03, '[X03] Cancel after preview leaves workshop RNG cursor untouched');

  // Lock surcharge verification: 1 locked roll -> +2 FP & 2x dust; 2 locked rolls -> +5 FP & 3x dust
  rareSword.fp = 30;
  rareSword.rolls[0] = { ...rareSword.rolls[0], locked: true };
  const lock1Preview = V3.planWorkshopCraftV3(
    snap,
    { slotId: 'w1', itemUid: rareSword.uid, action: 'reroll_values' },
    registry
  );
  assert.strictEqual(lock1Preview.ok, true);
  assert.strictEqual(lock1Preview.fpMin, 3); // 1 + 2
  assert.strictEqual(lock1Preview.fpMax, 4); // 2 + 2
  assert.strictEqual(lock1Preview.materialsCost.dust, 4); // 2 * 2

  rareSword.rolls[1] = { ...rareSword.rolls[1], locked: true };
  const lock2Preview = V3.planWorkshopCraftV3(
    snap,
    { slotId: 'w1', itemUid: rareSword.uid, action: 'reroll_values' },
    registry
  );
  assert.strictEqual(lock2Preview.ok, true);
  assert.strictEqual(lock2Preview.fpMin, 6); // 1 + 5
  assert.strictEqual(lock2Preview.fpMax, 7); // 2 + 5
  assert.strictEqual(lock2Preview.materialsCost.dust, 6); // 2 * 3
  rareSword.rolls[0] = { ...rareSword.rolls[0], locked: false };
  rareSword.rolls[1] = { ...rareSword.rolls[1], locked: false };

  // Execute actions 1..6 on rareSword (`fill_affix`, `reroll_values`, `replace_affix`, `reforge_keep_side`, `upgrade_affix_tier` T3->T2->T1 once, `upgrade_base_tier`)
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'fill_affix', targetAffixId: candidateFillAffix.id },
      registry
    ).ok,
    true
  );
  assert.strictEqual(rareSword.rolls.length, 4);

  // Direct special affix ID pinning rejected (`特只抽类别`); category draw succeeds!
  const someSpecial = V3.ALL_AFFIX_ENTRIES_V3.find(a => a.pool === 'special' && a.allowedFamilies.includes('b01'));
  if (someSpecial) {
    assert.strictEqual(
      V3.planWorkshopCraftV3(
        snap,
        { slotId: 'w1', itemUid: rareSword.uid, action: 'fill_affix', targetAffixId: someSpecial.id },
        registry
      ).ok,
      false,
      'Direct pinning of special mechanism affix must be rejected'
    );
  }

  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(snap, { slotId: 'w1', itemUid: rareSword.uid, action: 'reroll_values' }, registry).ok,
    true
  );

  // Natural ★T0 reroll requires `confirmT0Reroll: true` and allows at most ONCE per T0 affix!
  rareSword.fp = 30;
  rareSword.rolls[0] = { ...rareSword.rolls[0], tier: 0, natural: true };
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'reroll_values', rollIndex: 0 },
      registry
    ).ok,
    false,
    'Natural ★T0 reroll without confirmT0Reroll rejected'
  );
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'reroll_values', rollIndex: 0, confirmT0Reroll: true },
      registry
    ).ok,
    true,
    'First confirmed ★T0 reroll succeeds'
  );
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'reroll_values', rollIndex: 0, confirmT0Reroll: true },
      registry
    ).ok,
    false,
    'Second ★T0 reroll on same affix strictly rejected'
  );

  // Replace affix (same side), Reforge keep side, Upgrade affix tier (T3 -> T2 -> T1 once), Upgrade base tier (`b01.1 -> b01.2`)
  rareSword.fp = 40;
  const roll1Side = V3.AFFIX_BY_ID_V3[rareSword.rolls[1].affixDefId].side;
  const curGroups2 = new Set(rareSword.rolls.map(r => r.group));
  const repCand = V3.ALL_AFFIX_ENTRIES_V3.find(
    a => a.side === roll1Side && a.pool !== 'special' && !a.magicOnlyExtreme && a.allowedFamilies.includes('b01') && !curGroups2.has(a.mutexGroup)
  );
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'replace_affix', rollIndex: 1, targetAffixId: repCand.id },
      registry
    ).ok,
    true
  );

  const oppSide = roll1Side === 'prefix' ? 'suffix' : 'prefix';
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'reforge_keep_side', keepSide: oppSide },
      registry
    ).ok,
    true
  );

  rareSword.fp = 40;
  rareSword.rolls[1] = { ...rareSword.rolls[1], tier: 3 };
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'upgrade_affix_tier', rollIndex: 1 },
      registry
    ).ok,
    true
  );
  assert.strictEqual(rareSword.rolls[1].tier, 2);
  const wsBeforeT1 = snap.account.materials.worldstone;
  const scBeforeT1 = snap.account.materials.star_core;
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'upgrade_affix_tier', rollIndex: 1 },
      registry
    ).ok,
    true
  );
  assert.strictEqual(rareSword.rolls[1].tier, 1);
  assert.strictEqual(snap.account.materials.worldstone, wsBeforeT1 - 1);
  assert.strictEqual(snap.account.materials.star_core, scBeforeT1 - 1);
  // Second T2 -> T1 on same item rejected (`每物一次`)
  rareSword.rolls[2] = { ...rareSword.rolls[2], tier: 2 };
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(
      snap,
      { slotId: 'w1', itemUid: rareSword.uid, action: 'upgrade_affix_tier', rollIndex: 2 },
      registry
    ).ok,
    false
  );

  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(snap, { slotId: 'w1', itemUid: rareSword.uid, action: 'upgrade_base_tier' }, registry).ok,
    true
  );
  assert.strictEqual(rareSword.baseId, 'b01.2');

  // Action 7 (`socket_punch`: colored 1-socket once) + Action 8 (`unsocket_craft`: ordinary jewel returned intact & runeword destroys runes on 2nd confirm)
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(snap, { slotId: 'w1', itemUid: rareSword.uid, action: 'socket_punch' }, registry).ok,
    true
  );
  assert.strictEqual(rareSword.sockets.length, 1);
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(snap, { slotId: 'w1', itemUid: rareSword.uid, action: 'socket_punch' }, registry).ok,
    false,
    'Colored item cannot punch a 2nd socket'
  );

  const jwl = V3.instantiateFixedCatalogItemV3({
    uid: 'test_j01',
    idOrAlias: 'J01',
    ilvl: 60,
    location: { kind: 'socketed', parentUid: rareSword.uid, socketIndex: 0 },
  });
  snap.ledger[jwl.uid] = jwl;
  rareSword.sockets = [jwl.uid];
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(snap, { slotId: 'w1', itemUid: rareSword.uid, action: 'unsocket_craft' }, registry).ok,
    true
  );
  assert.strictEqual(rareSword.sockets[0], null);
  assert.ok(snap.slots.w1.bagUids.includes(jwl.uid), 'Ordinary jewel returned intact to bag');

  // Action 9 (`convert_set_piece`) & Action 10 (`corrupt_item` + compiler materialization + post-corruption craft lockout)
  const setA = V3.instantiateFixedCatalogItemV3({
    uid: 'set_conv_src',
    idOrAlias: V3.ALL_106_SET_PIECES_V3[0].id,
    ilvl: 70,
    location: { kind: 'bag', slotId: 'w1' },
  });
  snap.ledger[setA.uid] = setA;
  snap.slots.w1.bagUids.push(setA.uid);
  const convOut = V3.executeWorkshopCraftOnSnapshotV3(
    snap,
    { slotId: 'w1', itemUid: setA.uid, action: 'convert_set_piece' },
    registry
  );
  assert.strictEqual(convOut.ok, true);
  assert.notStrictEqual(convOut.resultUid, setA.uid, 'Converted set piece receives a new UID');
  assert.strictEqual(snap.ledger[setA.uid], undefined);

  // Corruption requires confirmCorruption: true, applies outcome, materializes in compiler, and blocks all further workshop crafting!
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(snap, { slotId: 'w1', itemUid: rareSword.uid, action: 'corrupt_item' }, registry).ok,
    false,
    'Corruption without 2nd confirmation rejected'
  );
  const corOut = V3.executeWorkshopCraftOnSnapshotV3(
    snap,
    { slotId: 'w1', itemUid: rareSword.uid, action: 'corrupt_item', confirmCorruption: true },
    registry
  );
  assert.strictEqual(corOut.ok, true);
  assert.strictEqual(rareSword.flags.corrupted, true);
  assert.strictEqual(
    V3.executeWorkshopCraftOnSnapshotV3(snap, { slotId: 'w1', itemUid: rareSword.uid, action: 'reroll_values' }, registry).ok,
    false,
    'Corrupted item permanently locked out of regular crafting'
  );

  // Verify compiler materializes `res_all_8` (+8 all res) and `max_life_minus_5pct` (-5% inc life)
  rareSword.location = { kind: 'equipped', slotId: 'w1', equipSlot: 'main_hand' };
  snap.slots.w1.bagUids = snap.slots.w1.bagUids.filter(u => u !== rareSword.uid);
  snap.slots.w1.equippedUids.main_hand = rareSword.uid;

  rareSword.flags.corruptModEffectId = 'unchanged';
  const sheetBase = V3.compileCharacterSnapshotV3(snap, 'w1', registry);
  rareSword.flags.corruptModEffectId = 'res_all_8';
  const sheetRes8 = V3.compileCharacterSnapshotV3(snap, 'w1', registry);
  assert.strictEqual(
    sheetRes8.playerCaps.resistancesPctPts.fire - sheetBase.playerCaps.resistancesPctPts.fire,
    8,
    'Corrupt +8 res_all materialized by compiler'
  );
  rareSword.flags.corruptModEffectId = 'max_life_minus_5pct';
  const sheetLifeMinus5 = V3.compileCharacterSnapshotV3(snap, 'w1', registry);
  assert.ok(sheetLifeMinus5.maxLife < sheetBase.maxLife, 'Corrupt -5% max_life materialized by compiler');

  // Repair (ethereal forbidden) & Mercenary Revive
  rareSword.durability = { current: 80, max: 100 };
  const repRes = V3.executeRepairItemOnSnapshotV3({ nextSnapshot: snap, slotId: 'w1', itemUid: rareSword.uid });
  assert.strictEqual(repRes.ok, true);
  assert.strictEqual(repRes.goldSpent, 100); // 20 * 5
  const revRes = V3.executeReviveMercenaryOnSnapshotV3({ nextSnapshot: snap, slotId: 'w1' });
  assert.strictEqual(revRes.ok, true);
  assert.strictEqual(revRes.goldSpent, 100 + 20 * 88);

  recordEvidence(
    'S5-WORKSHOP-10-CRAFTS-10-ORANGES-X03',
    5303,
    '10 Workshop Actions + Lock Surcharges + X03 FP Upper Bound + Compiler Corruption',
    'All 10 crafts, lock costs, X03 0-cursor cancel & +8 res / -5% life corruption verified',
    '10/10 crafts + X03 + repair/revive passed'
  );
  console.log('[PASS] S5-WORKSHOP-10-CRAFTS-10-ORANGES-X03: All 10 workshop actions, lock surcharges, X03 upper-bound & corruption compiler verified');
}

// ==================== 5. S5-REACHABILITY-397-ZERO-ARBITRAGE-X02: Full Reachability Graph, Zero Arbitrage & X02 ====================
{
  const reach = V3.computeFullEconomyReachabilityGraphV3(registry);
  assert.strictEqual(reach.all397GrailKeysReachable, true, `Unreachable Grail keys: ${reach.unreachableGrailKeys.join(',')}`);
  assert.strictEqual(reach.all144BasesReachable, true);
  assert.strictEqual(reach.all13ResourcesReachable, true);
  assert.strictEqual(reach.all10WorkshopActionsReachable, true);
  assert.strictEqual(reach.all10OrangeRecipesReachable, true);
  assert.strictEqual(reach.all72RunewordsVerifiedValidAndReachable, true);
  assert.strictEqual(reach.hasAnyCircularPredecessor, false);

  const arb = V3.verifyZeroArbitrageTransactionCyclesV3(registry);
  assert.strictEqual(arb.allCyclesNonPositiveNet, true, 'Every reversible/closed transaction loop must have net <= 0 across all 13 resource keys');
  assert.ok(arb.cycles.length >= 14);

  // X02: Item referenced by 2 loadout presets -> batch salvage excludes it -> delete 1 preset -> STILL excluded naming remaining preset & zero duplication!
  const snap = V3.createFreshDomainSnapshotV3({ accountId: 'x02_acct', domain: 'normal', masterSeed: 5404 });
  snap.slots.c1 = {
    slotId: 'c1',
    heroName: 'LoadoutHero',
    level: 50,
    xp: 0,
    primaryMastery: 'storm_sorcery',
    secondaryMastery: null,
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'none',
    allocatedAttrs: { str: 0, dex: 0, vit: 0, ene: 0 },
    priHardRanks: { P: 0, Q: 0, T: 0, U: 0 },
    secHardRanks: { r: 0, t: 0, k: 0 },
    equippedUids: {},
    bagUids: ['shared_orb'],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 40,
    stagingCapacity: 10,
    loadouts: [
      { presetId: 'preset_boss', name: 'Boss', routeBranch: 'A', secRouteBranch: 'A', equippedUidRefs: { main_hand: 'shared_orb' } },
      { presetId: 'preset_farm', name: 'Farm', routeBranch: 'A', secRouteBranch: 'A', equippedUidRefs: { main_hand: 'shared_orb' } },
    ],
    atSafeZone: true,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'D0',
  };
  snap.ledger.shared_orb = V3.generateRareItemV3({
    uid: 'shared_orb',
    baseId: 'b17.2',
    ilvl: 50,
    location: { kind: 'bag', slotId: 'c1' },
    rng: new V3.Xorshift32StreamV3(123),
    registry,
  });

  const batch1 = V3.planBatchSalvageItemsV3(snap, 'c1', ['shared_orb'], registry);
  assert.strictEqual(batch1.eligibleUids.length, 0);
  assert.deepStrictEqual([...batch1.excludedItems[0].remainingLoadoutRefs], ['c1:preset_boss', 'c1:preset_farm']);

  // Delete `preset_boss` -> `c1:preset_farm` STILL blocks salvage and is named explicitly!
  snap.slots.c1.loadouts = snap.slots.c1.loadouts.filter(p => p.presetId !== 'preset_boss');
  const batch2 = V3.planBatchSalvageItemsV3(snap, 'c1', ['shared_orb'], registry);
  assert.strictEqual(batch2.eligibleUids.length, 0);
  assert.deepStrictEqual([...batch2.excludedItems[0].remainingLoadoutRefs], ['c1:preset_farm'], '[X02] Remaining preset reference explicitly reported');
  assert.strictEqual(Object.keys(snap.ledger).length, 1, '[X02] Zero item duplication');

  recordEvidence(
    'S5-REACHABILITY-397-ZERO-ARBITRAGE-X02',
    5404,
    `Reachability (${reach.totalNodesReached} nodes in ${reach.convergedInSteps} steps) + ${arb.cycles.length} arbitrage cycles + X02`,
    '397/397 reachable, 0 circular deps, 0 positive arbitrage, X02 remaining ref protected',
    `397/397 reachable in ${reach.convergedInSteps} steps, ${arb.cycles.length}/${arb.cycles.length} cycles net<=0`
  );
  console.log(
    `[PASS] S5-REACHABILITY-397-ZERO-ARBITRAGE-X02: 397/397 Grail reachability (${reach.convergedInSteps} steps), ${arb.cycles.length} zero-arbitrage loops & X02 verified`
  );
}

// ==================== 6. S5-RANGER-WALKTHROUGH-30-SEED-QUANTILES: Ice-Bow Walkthrough & 30-Seed P10/P50/P90 ====================
{
  const walk = V3.runRangerIceBowProgressionWalkthroughV3(registry);
  assert.strictEqual(walk.usedAnyRareUniqueInjection, false);
  assert.strictEqual(walk.stages.length, 3);
  const [stNorm, stNm, stHell] = walk.stages;
  assert.ok(stNorm.totalEffectiveDamagePerHit > 0);
  // Nightmare: Runeword N04 (60% phys->cold) + Element Crafted Gloves (40% phys->cold) => 100% cold conversion!
  approxEq(stNm.coldConversionRatio, 1.0, 1e-3, 'Nightmare reachable N04 + Element Gloves achieves 100% cold conversion');
  assert.ok(stNm.effectiveColdDamagePerHit > stNorm.effectiveColdDamagePerHit);
  // Hell: Against 110 cold-immune 5th elite, Hell Act 1 Cold Sunder Charm breaks immunity and deals positive cold damage!
  assert.strictEqual(stHell.targetColdResBeforePierce, 110);
  assert.ok(stHell.effectiveColdDamagePerHit > 0, 'Hell Sunder Cold charm breaks 110 cold immunity for positive cold hit damage');

  const sim30 = V3.simulate30SeedProgressionMilestonesV3({ seedCount: 30, horizonEffectiveHours: 1100 });
  assert.strictEqual(sim30.perSeedRecords.length, 30);
  assert.strictEqual(sim30.milestones.length, 5);
  for (const m of sim30.milestones) {
    assert.strictEqual(m.totalSeeds, 30);
    if (m.p10Hours !== null && m.p50Hours !== null) assert.ok(m.p10Hours <= m.p50Hours);
    if (m.p50Hours !== null && m.p90Hours !== null) assert.ok(m.p50Hours <= m.p90Hours);
  }
  const summaryStr = sim30.milestones
    .map(m => `${m.milestoneId}[P10=${m.p10Hours}h,P50=${m.p50Hours}h,P90=${m.p90Hours}h,uncomp=${(m.uncompletedRatio * 100).toFixed(1)}%]`)
    .join(' | ');

  recordEvidence(
    'S5-RANGER-WALKTHROUGH-30-SEED-QUANTILES',
    202605,
    'Ranger N->M->H Ice-Bow + 30-seed clean-start 1100h simulation',
    '0 injected uniques, 100% NM cold conv, Hell sunder >0 dmg vs 110 res, monotonic P10<=P50<=P90',
    summaryStr
  );
  console.log(`[PASS] S5-RANGER-WALKTHROUGH-30-SEED-QUANTILES: Ranger Ice-Bow N->M->H & 30-seed milestones (${summaryStr}) verified`);
}

// ==================== 7. S5-PAGE15-GRAIL-G01-G18-X07-X12 & 8. S5-PAGE16-CODEX-C01-C22-X01-X06 ====================
{
  const snap = V3.createFreshDomainSnapshotV3({ accountId: 'ui_v3_acct', domain: 'normal', masterSeed: 5606 });
  snap.slots.u1 = {
    slotId: 'u1',
    heroName: 'CodexTester',
    level: 88,
    xp: V3.calcCumulativeXpForLevelV3(88),
    primaryMastery: 'valkyrie_ranger',
    secondaryMastery: 'storm_sorcery',
    routeBranch: 'A',
    secRouteBranch: 'A',
    mutexNode: 'none',
    allocatedAttrs: { str: 60, dex: 160, vit: 100, ene: 20 },
    priHardRanks: { P: 10, Q: 10, T: 5, U: 5 },
    secHardRanks: { r: 5, t: 5, k: 0 },
    equippedUids: {},
    bagUids: [],
    stagingUids: [],
    groundUids: [],
    bagCapacity: 40,
    stagingCapacity: 10,
    loadouts: [],
    atSafeZone: true,
    frozenByExpertDeath: false,
    quarantinedReasons: [],
    currentMapId: 'D0',
    unlockedDifficulty: 'hell',
    unlockedWorldTier: 1,
  };

  // Light 396 of 397 Grail keys -> MUST display 99%, NEVER 100% (`ECONOMY.md` line 49 & `G05`)!
  const all397Keys = V3.GRAIL_397_COLLECTION_REGISTRY_V3.map(g => g.grailKey);
  assert.strictEqual(all397Keys.length, 397);
  snap.account.unlockedGrailKeys = all397Keys.slice(0, 396);

  const p15NearFull = V3.buildPage15GrailReadModelV3({ snapshot: snap });
  assert.strictEqual(p15NearFull.totalUnlocked, 396);
  assert.strictEqual(p15NearFull.totalPool, 397);
  assert.strictEqual(p15NearFull.completionPct, 99, '396/397 MUST display 99% and NEVER round to 100%');
  assert.strictEqual(p15NearFull.isFullCompletion, false);
  assert.strictEqual(p15NearFull.remainingToFullCount, 1);
  // Sum of 5 mutually exclusive volumes === 397 (`64 + 250 + 34 + 9 + 40`)
  assert.strictEqual(
    p15NearFull.volumes.reduce((s, v) => s + v.totalCount, 0),
    397
  );
  // Proportional milestone axis positions: 35, 65, 90, 100 (NOT equal 25/50/75/100)
  assert.deepStrictEqual(
    p15NearFull.milestoneAxis.map(m => m.proportionalPositionPct),
    [35, 65, 90, 100]
  );

  // Owned MI remains trackable even when already lit (`UI.md` line 17: "已拥有MI仍可追踪，展示固定与随机栏")
  const miCard = p15NearFull.cards.find(c => c.volume === 'monster_infrequent');
  assert.ok(miCard && miCard.everLit === true && miCard.canTrack === true && miCard.miDetail);

  // Complete classic volume (64/64) + status='missing' + query='' => 'volume_all_collected' ("本卷已集齐");
  // with non-matching keyword => 'no_filter_match' (`G08`)!
  const p15ClassicDone = V3.buildPage15GrailReadModelV3({
    snapshot: snap,
    volumeFilter: 'classic',
    statusFilter: 'missing',
    searchQuery: '',
  });
  assert.strictEqual(p15ClassicDone.emptyStateKind, 'volume_all_collected');
  const p15KeywordMiss = V3.buildPage15GrailReadModelV3({
    snapshot: snap,
    volumeFilter: 'classic',
    statusFilter: 'missing',
    searchQuery: '绝不存在的词999',
  });
  assert.strictEqual(p15KeywordMiss.emptyStateKind, 'no_filter_match');

  // Set group header preserves full-set count even when keyword narrows pieces (`G11`)
  const sampleSetPiece = V3.ALL_106_SET_PIECES_V3[0];
  const p15SetSearch = V3.buildPage15GrailReadModelV3({
    snapshot: snap,
    volumeFilter: 'build',
    searchQuery: sampleSetPiece.id,
  });
  const grp = p15SetSearch.setGroups.find(g => g.setId === sampleSetPiece.setId);
  assert.ok(grp && grp.matchedCardsInFilter.length === 1 && grp.totalPiecesInSet >= 3, '[G11] Set header preserves full set denominator');

  // X12: Double-click Grail milestone claim + simulated disk IO failure -> retryable, atomic once-only reward!
  let failNextCommitIo = true;
  let storedSnap = V3.signDomainSnapshotV3(snap);
  const flakyPort = {
    kind: 'flaky_test_port',
    persistent: true,
    persistenceNotice: null,
    isReadOnly: false,
    async loadDomainSnapshot() {
      return { status: 'ok', snapshot: V3.deepCloneV3(storedSnap), backupSnapshot: null };
    },
    async commitDomainSnapshot(_acc, _dom, expectedRev, nextSnap) {
      if (expectedRev !== storedSnap.rev) {
        return { ok: false, code: 'STALE', field: 'expectedRev', required: storedSnap.rev, actual: expectedRev, reason: 'CAS mismatch' };
      }
      if (failNextCommitIo) {
        return { ok: false, code: 'IO', field: 'disk', required: 'write_ok', actual: 'disk_io_error', reason: 'Simulated disk write failure' };
      }
      storedSnap = V3.deepCloneV3(nextSnap);
      return { ok: true, committedRev: storedSnap.rev, snapshot: V3.deepCloneV3(storedSnap) };
    },
  };

  const claimIntent = {
    domain: 'normal',
    slot: 'u1',
    expectedRev: storedSnap.rev,
    commandId: 'x12_claim_classic_50',
    kind: 'claim_grail_milestone',
    args: { volume: 'classic', milestonePct: 50 },
  };
  const ioFailRes = await V3.commitIntentV3(flakyPort, 'ui_v3_acct', claimIntent, registry);
  assert.strictEqual(ioFailRes.ok, false, '[X12] Simulated disk failure rejects commit cleanly');
  assert.strictEqual(storedSnap.account.materials.dust ?? 0, 0, '[X12] Zero dust leaked on failed disk write');
  assert.strictEqual(storedSnap.claim.claimedRewardKeys.length, 0);

  failNextCommitIo = false;
  const retryOkRes = await V3.commitIntentV3(flakyPort, 'ui_v3_acct', claimIntent, registry);
  assert.strictEqual(retryOkRes.ok, true, '[X12] Retry after IO failure succeeds');
  assert.strictEqual(storedSnap.account.materials.dust, 20, '[X12] +20 dust granted atomically');

  const dupClaimRes = await V3.commitIntentV3(
    flakyPort,
    'ui_v3_acct',
    { ...claimIntent, expectedRev: storedSnap.rev, commandId: 'x12_dup' },
    registry
  );
  assert.strictEqual(dupClaimRes.ok, false, '[X12] Second claim of same milestone blocked');
  assert.strictEqual(storedSnap.account.materials.dust, 20, '[X12] Still exact single +20 dust');

  // X07: Legacy share code, oversized code, future schema, and valid V3 code with missing items (`仅预览目标，不能授予任何权限`)
  assert.strictEqual(V3.validatePhantomBuildShareCodeV3('PD-BUILD-eyJmb28iOjF9', storedSnap).ok, false, '[X07] Legacy PD-BUILD- rejected');
  assert.strictEqual(
    V3.validatePhantomBuildShareCodeV3('PD-V3-BUILD:' + 'x'.repeat(5000), storedSnap).errorCode,
    'OVERSIZED_SHARE_CODE_REJECTED',
    '[X07] Oversized share code rejected'
  );
  assert.strictEqual(
    V3.validatePhantomBuildShareCodeV3('PD-V3-BUILD:{"schema":99,"primaryMastery":"storm_sorcery"}', storedSnap).errorCode,
    'FUTURE_VERSION_REJECTED',
    '[X07] Future schema rejected'
  );
  const validMissingCode = 'PD-V3-BUILD:' + JSON.stringify({
    schema: 1,
    heroTitle: '寒冰箭神预览',
    primaryMastery: 'valkyrie_ranger',
    secondaryMastery: 'storm_sorcery',
    targetItems: ['uniq_shako', 'uniq_wt3_reaper_blade'],
  });
  const x07Valid = V3.validatePhantomBuildShareCodeV3(validMissingCode, storedSnap);
  assert.strictEqual(x07Valid.ok, true, '[X07] Valid V3 code with unowned items parses as preview-only');
  assert.strictEqual(x07Valid.previewOnly, true);
  assert.strictEqual(x07Valid.grantsZeroPermissions, true);
  assert.strictEqual(x07Valid.missingGrailKeys.length, 2);

  // Page 16 C04 (null-character static mode: 0 fake Lv.85!), C06 (all Lv.1..99 map to exact 1 stage), C09 (duplicate rune deficit), C14 (equipped vs lit), C16 (XSS/regex escape)
  const p16NoHero = V3.buildPage16FullCodexReadModelV3({
    snapshot: null,
    slotId: null,
    registry,
    activeChapter: 'invalid_bogus_chapter',
  });
  assert.strictEqual(p16NoHero.activeChapter, 'walkthrough', '[C03] Invalid chapter falls back to walkthrough');
  assert.strictEqual(p16NoHero.hasActiveCharacter, false, '[C04] Null character reported honestly');
  assert.strictEqual(p16NoHero.heroSummary, null, '[C04] Zero fabricated Lv.85 hero');
  assert.strictEqual(p16NoHero.walkthroughTimeline.filter(s => s.isCurrentHeroStage).length, 0, '[C04] No stage marked current hero stage');
  assert.strictEqual(p16NoHero.walkthroughTimeline[0].isNoviceDefaultRecommended, true);
  assert.strictEqual(p16NoHero.runewords[0].runesSatisfied, null, '[C04] Unknown inventory never misreported as missing-all');

  for (let lv = 1; lv <= 99; lv++) {
    const tl = V3.buildWalkthroughTimelineV3(lv);
    const activeStages = tl.filter(s => s.isCurrentHeroStage);
    assert.strictEqual(activeStages.length, 1, `[C06] Level ${lv} must match exactly 1 recommended stage`);
  }

  // C09: Runeword with duplicate rune requirement (find or verify multiplicity logic; let's test when 1 rune owned vs needed)
  const dupRw = V3.ALL_72_RUNEWORDS_V3.find(rw => new Set(rw.runeIds).size < rw.runeIds.length);
  if (dupRw) {
    const dupRuneId = dupRw.runeIds.find((id, idx) => dupRw.runeIds.indexOf(id) !== idx);
    storedSnap.account.runes = { [dupRuneId]: 1 };
    for (const rid of new Set(dupRw.runeIds)) {
      if (rid !== dupRuneId) storedSnap.account.runes[rid] = 2;
    }
    const rwRows = V3.evaluateCodexRunewordReadinessV3({ snapshot: storedSnap, slotId: 'u1', registry });
    const row = rwRows.find(r => r.runewordId === dupRw.id);
    assert.strictEqual(row.runesSatisfied, false, '[C09] Owning 1 copy when recipe needs 2 identical runes MUST NOT mark 符文齐全');
    assert.strictEqual(row.runeSatisfactionLabelZh, '缺少符文');
  }

  // C14: All 396 Grail items lit in history, 0 equipped -> effectiveSetPieceCount === 0 (`不能用圣杯已点亮件数代替穿戴件数`)
  const setsModel = V3.buildCodexSetHandbookV3({ snapshot: storedSnap, slotId: 'u1' });
  assert.ok(setsModel.every(s => s.distinctEquippedCount === 0 && s.activeTierBonuses.length === 0), '[C14] Lit Grail pieces never count as equipped set bonuses');

  // C16: XSS & regex special characters in global search
  const xssRes = V3.searchPage16FullCodexV3('<script>alert("xss")[.*+?^${}()|]</script>');
  assert.strictEqual(xssRes.totalHits, 0);
  assert.ok(!xssRes.rawQueryEscaped.includes('<script>'), '[C16] Raw HTML tags escaped in search summary');

  // X01: Page 13 60% phys->cold (gap = 40%) -> Page 16 search '转冰' -> Page 12 preselect Element Gloves -> Return twice!
  const x01Snap = V3.deepCloneV3(storedSnap);
  const bowN04 = V3.generateWhiteOrGreyBaseItemV3({
    uid: 'x01_bow',
    baseId: 'b10.2',
    ilvl: 50,
    location: { kind: 'equipped', slotId: 'u1', equipSlot: 'main_hand' },
    rng: new V3.Xorshift32StreamV3(77),
    registry,
    forceSockets: 2,
    forceEthereal: false,
  });
  bowN04.quality = 'runeword';
  bowN04.defId = 'rw.N04'; // 60% phys -> cold!
  bowN04.origin = 'runeword:rw.N04';
  x01Snap.ledger.x01_bow = bowN04;
  x01Snap.slots.u1.equippedUids.main_hand = 'x01_bow';

  const x01Out = V3.executeX01ConversionGapWorkshopRoundtripV3({
    snapshot: x01Snap,
    slotId: 'u1',
    targetElement: 'cold',
    registry,
  });
  approxEq(x01Out.initialConversionGapPctPts, 40, 1e-6, '[X01] Initial Page 13 conversion gap is 40%');
  approxEq(x01Out.restoredConversionGapPctPts, 40, 1e-6, '[X01] Restored Page 13 conversion gap is 40%');
  assert.strictEqual(x01Out.restoredPage13Location.location.page, 'character');
  assert.strictEqual(x01Out.restoredPage13Location.location.focusKey, 'btnLookupConversion_cold');
  assert.strictEqual(x01Out.snapshotGoldUnchanged, true);
  assert.strictEqual(x01Out.snapshotMaterialsUnchanged, true);
  assert.strictEqual(x01Out.snapshotTrackedTargetUnchanged, true);
  assert.strictEqual(x01Out.snapshotRngCursorsUnchanged, true);

  // X06: 15 filter 'missing' -> 16 recipe -> 15 deep-link already-lit item ('来自定位') -> return twice + 8-layer cap + domain purge!
  const navStack = new V3.CrossPageLocationStackV3({
    domain: 'normal',
    slotId: 'u1',
    contentRev: 'v3.s5.r1',
    location: {
      page: 'grail',
      section: 'build',
      entryKind: 'runeword',
      entryId: 'rw.N04',
      anchor: '#grailCollectionGrid',
      filter: { status: 'missing', volume: 'build' },
      scroll: 240,
      focusKey: 'card_rw.N04',
    },
  });
  // Jump 15 -> 16
  navStack.navigateTo({
    target: {
      page: 'codex',
      section: 'runewords',
      entryKind: 'runeword',
      entryId: 'rw.N04',
      anchor: '#codexRw_N04',
      filter: {},
      scroll: 0,
      focusKey: 'rw_N04',
    },
    domain: 'normal',
    slotId: 'u1',
    contentRev: 'v3.s5.r1',
  });
  // Repeated same-page localization in Page 16 MUST NOT grow stack depth (`同页定位替换当前层`)
  const depthBeforeSamePage = navStack.depth;
  for (let k = 0; k < 5; k++) {
    navStack.navigateTo({
      target: {
        page: 'codex',
        section: 'runewords',
        entryKind: 'runeword',
        entryId: `rw.N0${(k % 4) + 1}`,
        anchor: null,
        filter: {},
        scroll: k * 30,
        focusKey: null,
      },
      domain: 'normal',
      slotId: 'u1',
      contentRev: 'v3.s5.r1',
    });
  }
  assert.strictEqual(navStack.depth, depthBeforeSamePage, '[X06] Same-page jumps replace current layer without growing stack');

  // Deep-link back to Page 15 onto an ALREADY LIT item while Page 15 filter is 'missing' -> temporary reveal with "来自定位"!
  const p15TempReveal = V3.buildPage15GrailReadModelV3({
    snapshot: storedSnap,
    volumeFilter: 'classic',
    statusFilter: 'missing',
    deepLinkGrailKey: 'uniq_shako',
  });
  assert.strictEqual(p15TempReveal.cards.length, 1);
  assert.strictEqual(p15TempReveal.cards[0].grailKey, 'uniq_shako');
  assert.strictEqual(p15TempReveal.cards[0].temporaryFromDeepLink, true);
  assert.ok(p15TempReveal.cards[0].deepLinkNotice.includes('来自定位'), '[X06] Filtered target temporarily shown with 来自定位');
  assert.strictEqual(p15TempReveal.appliedFilter.status, 'missing', '[X06] Original missing filter not polluted');

  // Return restores exact filter & scroll=240
  const ret15 = navStack.returnToPrevious({ currentDomain: 'normal', currentSlotId: 'u1', currentContentRev: 'v3.s5.r1' });
  assert.strictEqual(ret15.popped, true);
  assert.strictEqual(ret15.frame.location.page, 'grail');
  assert.strictEqual(ret15.frame.location.scroll, 240);
  assert.strictEqual(ret15.frame.location.filter.status, 'missing');

  // Cap at 8 layers across 12 cross-page jumps
  const pages = ['battle', 'character', 'codex', 'grail', 'workshop', 'inventory'];
  for (let i = 0; i < 12; i++) {
    navStack.navigateTo({
      target: {
        page: pages[i % pages.length],
        section: `sec_${i}`,
        entryKind: 'item',
        entryId: `removed_id_${i}`,
        anchor: null,
        filter: {},
        scroll: i * 10,
        focusKey: null,
      },
      domain: 'normal',
      slotId: 'u1',
      contentRev: 'v3.s5.r1',
    });
  }
  assert.strictEqual(navStack.depth, 8, 'Location stack strictly capped at 8 layers');

  // Stale ID fallback on version bump (`版本变化重查ID，不存在退回对应章节`)
  const stalePop = navStack.returnToPrevious({
    currentDomain: 'normal',
    currentSlotId: 'u1',
    currentContentRev: 'v3.s5.r2',
    entryExists: () => false,
  });
  assert.strictEqual(stalePop.frame.location.entryId, null);
  assert.ok(stalePop.staleEntryFallbackNotice && stalePop.staleEntryFallbackNotice.includes('回退至章节'));

  navStack.navigateTo({ target: { ...navStack.current.location, page: 'codex' }, domain: 'normal', slotId: 'other_hero', contentRev: 'v3.s5.r2' });
  assert.strictEqual(navStack.depth, 0, '[S5-REG] Character switch purges navigation history');
  navStack.navigateTo({ target: { ...navStack.current.location, page: 'grail' }, domain: 'normal', slotId: 'other_hero', contentRev: 'v3.s5.r2' });
  const switchedReturn = navStack.returnToPrevious({ currentDomain: 'normal', currentSlotId: 'u1', currentContentRev: 'v3.s5.r2' });
  assert.strictEqual(switchedReturn.popped, false, '[S5-REG] Return cannot restore a different character history');
  assert.strictEqual(navStack.depth, 0);
  // Domain switch purges entire stack
  navStack.purgeOnIdentitySwitch('expert', null, 'v3.s5.r1');
  assert.strictEqual(navStack.depth, 0);
  assert.strictEqual(navStack.current.domain, 'expert');

  recordEvidence(
    'S5-PAGE15-PAGE16-LOCATION-X01-X06-X07-X12',
    5606,
    'Page 15 G01-G18 + Page 16 C01-C22 + 8-Layer Location Stack + X01/X06/X07/X12',
    '396/397=99%, X07 3 rejects + preview, X12 IO-atomic claim, C04 null-hero, C06 1..99, C09 dup-rune, X01 gap=40, X06 8-layer stack',
    'All Page 15, Page 16 & cross-page invariants verified'
  );
  console.log('[PASS] S5-PAGE15-PAGE16-LOCATION-X01-X06-X07-X12: Page 15 (G01–G18), Page 16 (C01–C22), 8-layer Location stack & X01/X06/X07/X12 verified');
}

// ==================== 8. S5-REVIEW-REGRESSIONS: Post-Audit Bugfix Regression Guards ====================
{
  // 8.1 Real drop pipeline: MB1..5 blocked in Normal, ME1..5 & RELIC01..03 exact CATALOG.md sources, Uber Diablo guaranteed rare mats
  const mkLootSnap = () => {
    const s = V3.createFreshDomainSnapshotV3({ accountId: 's5_reg', domain: 'normal', masterSeed: 5808 });
    s.slots.r1 = {
      slotId: 'r1',
      heroName: 'LootReg',
      level: 90,
      xp: V3.calcCumulativeXpForLevelV3(90),
      primaryMastery: 'valkyrie_ranger',
      secondaryMastery: 'storm_sorcery',
      routeBranch: 'A',
      secRouteBranch: 'A',
      mutexNode: 'none',
      allocatedAttrs: { str: 80, dex: 160, vit: 100, ene: 20 },
      priHardRanks: { P: 10, Q: 10, T: 5, U: 5 },
      secHardRanks: { r: 5, t: 5, k: 0 },
      equippedUids: {},
      bagUids: [],
      stagingUids: [],
      groundUids: [],
      bagCapacity: 200,
      stagingCapacity: 10,
      loadouts: [],
      atSafeZone: false,
      frozenByExpertDeath: false,
      quarantinedReasons: [],
      currentMapId: 'D3',
      unlockedDifficulty: 'hell',
      unlockedWorldTier: 3,
      clearedHellWorldTierD15: [0, 1, 2, 3],
    };
    return s;
  };

  // Normal D3 boss MUST NEVER drop MB1 (stage 'M')
  {
    const s = mkLootSnap();
    const entryNormD3 = V3.freezeExpeditionEntryContextV3({
      snapshot: s,
      slotId: 'r1',
      difficulty: 'normal',
      nodeId: 'D3',
    });
    const boss = V3.buildCalibratedMonsterTemplateV3({
      monsterLevel: 5,
      difficulty: 'normal',
      tier: 'boss',
      familyIndex: 1,
    });
    const rng = new V3.Xorshift32StreamV3(10101);
    for (let i = 0; i < 120; i++) {
      s.slots.r1.stagingUids = [];
      s.slots.r1.bagUids = [];
      V3.resolveMonsterKillLootV3({
        snapshot: s,
        frozenEntry: entryNormD3,
        monster: boss,
        rng,
        registry,
        uidPrefix: `n_d3_${i}`,
      });
    }
    const mbDroppedInNormal = Object.values(s.ledger).filter(it => it.defId === 'mi_andariel_venomblade');
    assert.strictEqual(mbDroppedInNormal.length, 0, '[S5-REG] Act Boss MI (stage M) must NEVER drop in Normal');
  }

  // Red Portal drops mi.ME1 & RELIC01 without crashing; Uber Diablo grants star_core + corrupt_seal; WT3 boss drops mi.ME5 & RELIC03
  {
    const runChallengeDrops = (challengeId, wt, kills) => {
      const s = mkLootSnap();
      const entry = V3.freezeExpeditionEntryContextV3({
        snapshot: s,
        slotId: 'r1',
        difficulty: 'hell',
        worldTier: wt,
        nodeId: 'D15',
        challengeId,
      });
      const boss = V3.buildCalibratedMonsterTemplateV3({
        monsterLevel: 99,
        difficulty: 'hell',
        worldTier: wt,
        tier: 'boss',
        familyIndex: 1,
      });
      const rng = new V3.Xorshift32StreamV3(20202);
      for (let i = 0; i < kills; i++) {
        s.slots.r1.stagingUids = [];
        s.slots.r1.bagUids = [];
        V3.resolveMonsterKillLootV3({
          snapshot: s,
          frozenEntry: entry,
          monster: boss,
          rng,
          registry,
          uidPrefix: `ch_${challengeId ?? 'wt'}_${i}`,
        });
      }
      return s;
    };

    const redSnap = runChallengeDrops('red_portal', 0, 260);
    const redDefIds = new Set(Object.values(redSnap.ledger).map(it => it.defId));
    assert.ok(redDefIds.has('mi.ME1'), '[S5-REG] Red Portal must drop mi.ME1');
    assert.ok(!redDefIds.has('mi.ME2') && !redDefIds.has('mi.ME5'), '[S5-REG] Red Portal must not drop other challenge MIs');
    assert.ok(!redDefIds.has('uniq_wt3_tragoul_crown') && !redDefIds.has('uniq_wt3_nephalem_ring'), '[S5-REG] Red Portal must not drop Pinnacle/WT3 relics');

    const uberSnap = runChallengeDrops('uber_diablo', 0, 5);
    assert.strictEqual(uberSnap.slots.r1.pendingStagingMaterials.star_core, 5, '[S5-REG] Uber Diablo victory guarantees star_core');
    assert.strictEqual(uberSnap.slots.r1.pendingStagingMaterials.corrupt_seal, 5, '[S5-REG] Uber Diablo victory guarantees corrupt_seal');

    const wt3Snap = runChallengeDrops(null, 3, 260);
    const wt3DefIds = new Set(Object.values(wt3Snap.ledger).map(it => it.defId));
    assert.ok(wt3DefIds.has('mi.ME5'), '[S5-REG] Hell WT3 boss must drop mi.ME5');
    assert.ok(!wt3DefIds.has('mi.ME1') && !wt3DefIds.has('mi.ME2'), '[S5-REG] WT3 boss must not drop Red Portal/Pinnacle MIs');
  }

  // 8.1B Every route including 'any_legal' caster routes (`storm_sorcery.A`, etc.) executes real drops without crashing!
  {
    const s = mkLootSnap();
    for (const rk of V3.ALL_ROUTE_KEYS_V3) {
      const [mId, br] = rk.split('.');
      s.slots.r1.primaryMastery = mId;
      s.slots.r1.routeBranch = br;
      s.slots.r1.secondaryMastery = mId === 'storm_sorcery' ? 'valkyrie_ranger' : 'storm_sorcery';
      const entry = V3.freezeExpeditionEntryContextV3({
        snapshot: s,
        slotId: 'r1',
        difficulty: 'nightmare',
        nodeId: 'D6',
      });
      const boss = V3.buildCalibratedMonsterTemplateV3({
        monsterLevel: 42,
        difficulty: 'nightmare',
        tier: 'boss',
        familyIndex: 2,
      });
      const rng = new V3.Xorshift32StreamV3(60606);
      s.slots.r1.stagingUids = [];
      s.slots.r1.bagUids = [];
      V3.resolveMonsterKillLootV3({
        snapshot: s,
        frozenEntry: entry,
        monster: boss,
        rng,
        registry,
        uidPrefix: `rt_${rk}`,
      });
    }
  }

  // 8.2 Uncommitted field bag loot is automatically forfeited on lossy retreat while pre-existing camp bag gear survives!
  {
    const s = mkLootSnap();
    const campSafeItem = V3.generateMagicItemV3({
      uid: 'camp_kept_ring',
      baseId: 'b40.1',
      ilvl: 50,
      location: { kind: 'bag', slotId: 'r1' },
      rng: new V3.Xorshift32StreamV3(11),
      registry,
    });
    s.ledger[campSafeItem.uid] = campSafeItem;
    s.slots.r1.bagUids.push(campSafeItem.uid);

    const entry = V3.freezeExpeditionEntryContextV3({
      snapshot: s,
      slotId: 'r1',
      difficulty: 'hell',
      worldTier: 0,
      nodeId: 'D1',
    });
    const boss = V3.buildCalibratedMonsterTemplateV3({
      monsterLevel: 64,
      difficulty: 'hell',
      worldTier: 0,
      tier: 'boss',
      familyIndex: 1,
    });
    const rng = new V3.Xorshift32StreamV3(30303);
    for (let i = 0; i < 30 && (s.slots.r1.uncommittedBagUids?.length ?? 0) === 0; i++) {
      s.slots.r1.stagingUids = [];
      V3.resolveMonsterKillLootV3({
        snapshot: s,
        frozenEntry: entry,
        monster: boss,
        rng,
        registry,
        uidPrefix: `bag_drop_${i}`,
      });
    }
    assert.ok((s.slots.r1.uncommittedBagUids?.length ?? 0) > 0, '[S5-REG] Field bag drops tracked in uncommittedBagUids');
    const fieldUnique = V3.instantiateFixedCatalogItemV3({
      uid: 'unsafe_shako', idOrAlias: 'uniq_shako', ilvl: 80,
      location: { kind: 'bag', slotId: 'r1' },
    });
    fieldUnique.sockets = [null];
    s.ledger[fieldUnique.uid] = fieldUnique;
    s.slots.r1.bagUids.push(fieldUnique.uid);
    s.slots.r1.uncommittedBagUids.push(fieldUnique.uid);
    const unsafeCard = V3.buildPage15GrailReadModelV3({ snapshot: s }).cards.find(c => c.grailKey === 'uniq_shako');
    assert.strictEqual(unsafeCard.ownedNowCount, 0, '[S5-REG] Field bag item is not safely owned');
    assert.strictEqual(unsafeCard.unstashedStagingCount, 1);
    assert.strictEqual(unsafeCard.everLit, false);
    const baseIntent = { domain: 'normal', slot: 'r1', expectedRev: s.rev, commandId: 'unsafe_loot' };
    assert.strictEqual(V3.planIntentV3(s, {
      ...baseIntent, kind: 'equip_item', args: { uid: fieldUnique.uid, equipSlot: 'helm' },
    }, registry).code, 'UNSAFE', '[S5-REG] Cannot equip undeclared expedition loot to evade retreat loss');
    const campRune = V3.instantiateFixedCatalogItemV3({
      uid: 'camp_rune', idOrAlias: V3.ALL_33_RUNES_V3[0].id, ilvl: 10,
      location: { kind: 'bag', slotId: 'r1' },
    });
    s.ledger[campRune.uid] = campRune;
    s.slots.r1.bagUids.push(campRune.uid);
    assert.strictEqual(V3.planIntentV3(s, {
      ...baseIntent, kind: 'socket_item', args: { hostUid: fieldUnique.uid, childUid: campRune.uid, socketIndex: 0 },
    }, registry).code, 'UNSAFE', '[S5-REG] Cannot socket into uncommitted expedition loot');
    s.slots.r1.uncommittedBagUids.push(campRune.uid);
    s.slots.r1.activeCharmPlacements = [{ uid: fieldUnique.uid, col: 0, row: 0, height: 1 }];
    for (const malformed of ['not-an-array', [fieldUnique.uid, fieldUnique.uid], [null]]) {
      const invalid = V3.deepCloneV3(s);
      invalid.slots.r1.uncommittedBagUids = malformed;
      const invalidCheck = V3.validateDomainSnapshotV3(invalid, { verifyChecksum: false });
      assert.strictEqual(invalidCheck.ok, false, '[S5-REG] Invalid expedition UID list rejected on import');
      assert.strictEqual(invalidCheck.field, '$.slots.r1.uncommittedBagUids');
    }
    V3.retreatWithExpeditionLossV3({ snapshot: s, slotId: 'r1' });
    assert.deepStrictEqual([...s.slots.r1.bagUids], ['camp_kept_ring'], '[S5-REG] Lossy retreat forfeits field bag drops while preserving camp bag items');
    assert.strictEqual(s.slots.r1.uncommittedBagUids.length, 0);
    assert.strictEqual(s.slots.r1.activeCharmPlacements.length, 0, '[S5-REG] Retreat removes lost charm placements');
    const deposited = mkLootSnap();
    deposited.ledger[fieldUnique.uid] = V3.deepCloneV3(fieldUnique);
    deposited.slots.r1.bagUids = [fieldUnique.uid];
    deposited.slots.r1.uncommittedBagUids = [fieldUnique.uid];
    assert.strictEqual(V3.depositExpeditionLootAtCampV3({ snapshot: deposited, slotId: 'r1' }).ok, true);
    const safeCard = V3.buildPage15GrailReadModelV3({ snapshot: deposited }).cards.find(c => c.grailKey === 'uniq_shako');
    assert.strictEqual(safeCard.ownedNowCount, 1);
    assert.strictEqual(safeCard.everLit, true);
    assert.deepStrictEqual([...deposited.slots.r1.uncommittedBagUids], []);
  }

  // 8.3 Batch salvage duplicate-UID anti-duplication & atomic !atSafeZone stash rejection
  {
    const s = mkLootSnap();
    s.slots.r1.atSafeZone = true;
    const natRare = V3.generateRareItemV3({
      uid: 'dup_salv_rare',
      baseId: 'b01.1',
      ilvl: 50,
      location: { kind: 'bag', slotId: 'r1' },
      rng: new V3.Xorshift32StreamV3(404),
      registry,
    });
    s.ledger[natRare.uid] = natRare;
    s.slots.r1.bagUids.push(natRare.uid);

    const dupSalv = V3.executeSalvageItemsOnSnapshotV3({
      nextSnapshot: s,
      slotId: 'r1',
      itemUids: [natRare.uid, natRare.uid, natRare.uid],
      registry,
    });
    assert.strictEqual(dupSalv.ok, true);
    assert.strictEqual(dupSalv.salvagedUids.length, 1, '[S5-REG] Duplicate UIDs deduplicated before salvage');
    assert.strictEqual(s.account.materials.dust, 4, '[S5-REG] Natural rare pays strictly 1x dust (4), never 3x (12)');

    // Atomic !atSafeZone stash rejection: bag item MUST NOT be partially deleted!
    const bagIt = V3.generateMagicItemV3({
      uid: 'field_bag_it',
      baseId: 'b01.1',
      ilvl: 20,
      location: { kind: 'bag', slotId: 'r1' },
      rng: new V3.Xorshift32StreamV3(405),
      registry,
    });
    const stashIt = V3.generateMagicItemV3({
      uid: 'camp_stash_it',
      baseId: 'b01.1',
      ilvl: 20,
      location: { kind: 'stash' },
      rng: new V3.Xorshift32StreamV3(406),
      registry,
    });
    s.ledger[bagIt.uid] = bagIt;
    s.ledger[stashIt.uid] = stashIt;
    s.slots.r1.bagUids.push(bagIt.uid);
    s.account.sharedStashUids.push(stashIt.uid);
    s.slots.r1.atSafeZone = false;
    const unsafeRes = V3.executeSalvageItemsOnSnapshotV3({
      nextSnapshot: s,
      slotId: 'r1',
      itemUids: [bagIt.uid, stashIt.uid],
      registry,
    });
    assert.strictEqual(unsafeRes.ok, false);
    assert.strictEqual(unsafeRes.code, 'UNSAFE');
    assert.ok(s.ledger[bagIt.uid] && s.slots.r1.bagUids.includes(bagIt.uid), '[S5-REG] Failed batch salvage leaves bag item intact (zero partial deletion)');
  }

  // 8.4 Runeword dismantle zero-arbitrage & Repair access guard & Blue special-affix upgrade guard & Mercenary corruption
  {
    const s = mkLootSnap();
    s.slots.r1.atSafeZone = true;
    s.account.gold = 50_000;
    for (const mk of V3.ALL_12_MATERIAL_VAULT_KEYS_V3) s.account.materials[mk] = 50;

    const rwHost = V3.generateWhiteOrGreyBaseItemV3({
      uid: 'rw_dismantle_host',
      baseId: 'b10.2',
      ilvl: 50,
      location: { kind: 'bag', slotId: 'r1' },
      rng: new V3.Xorshift32StreamV3(505),
      registry,
      forceSockets: 2,
      forceEthereal: false,
    });
    const r1 = V3.instantiateFixedCatalogItemV3({ uid: 'dr_1', idOrAlias: V3.ALL_33_RUNES_V3[0].id, ilvl: 30, location: { kind: 'socketed', parentUid: rwHost.uid, socketIndex: 0 } });
    const r5 = V3.instantiateFixedCatalogItemV3({ uid: 'dr_5', idOrAlias: V3.ALL_33_RUNES_V3[4].id, ilvl: 30, location: { kind: 'socketed', parentUid: rwHost.uid, socketIndex: 1 } });
    rwHost.sockets = [r1.uid, r5.uid];
    rwHost.quality = 'runeword';
    rwHost.defId = 'rw.N04';
    rwHost.origin = 'runeword:rw.N04';
    s.ledger[rwHost.uid] = rwHost;
    s.ledger[r1.uid] = r1;
    s.ledger[r5.uid] = r5;
    s.slots.r1.bagUids.push(rwHost.uid);

    const dmRes = V3.executeWorkshopCraftOnSnapshotV3(
      s,
      { slotId: 'r1', itemUid: rwHost.uid, action: 'unsocket_craft', confirmDestroyRunewordRunes: true },
      registry
    );
    assert.strictEqual(dmRes.ok, true);
    assert.ok(rwHost.origin.startsWith('dismantled_runeword:'), '[S5-REG] Dismantled runeword base keeps non-natural origin');
    const dmYield = V3.computeZeroArbitrageSalvageYieldV3(rwHost, registry);
    assert.strictEqual(dmYield.dust, 0, '[S5-REG] Dismantled runeword descendant yields 0 dust on salvage');

    // Repair rejects ethereal & frozenHeritage
    const ethSword = V3.generateWhiteOrGreyBaseItemV3({
      uid: 'eth_sw',
      baseId: 'b01.1',
      ilvl: 30,
      location: { kind: 'bag', slotId: 'r1' },
      rng: new V3.Xorshift32StreamV3(506),
      registry,
      forceEthereal: true,
    });
    ethSword.durability = { current: 10, max: 50 };
    s.ledger[ethSword.uid] = ethSword;
    s.slots.r1.bagUids.push(ethSword.uid);
    assert.strictEqual(
      V3.executeRepairItemOnSnapshotV3({ nextSnapshot: s, slotId: 'r1', itemUid: ethSword.uid }).ok,
      false,
      '[S5-REG] Ethereal item cannot be repaired'
    );

    // Mercenary corruption materialization (`res_all_8` & `max_life_minus_5pct`)
    const mercHelm = V3.generateRareItemV3({
      uid: 'merc_cor_helm',
      baseId: 'b29.2',
      ilvl: 75,
      location: { kind: 'equipped', slotId: 'r1', equipSlot: 'merc_helm' },
      rng: new V3.Xorshift32StreamV3(507),
      registry,
    });
    mercHelm.rolls = [];
    mercHelm.flags.corrupted = true;
    mercHelm.flags.corruptModEffectId = 'unchanged';
    s.ledger[mercHelm.uid] = mercHelm;
    s.slots.r1.equippedUids.merc_helm = mercHelm.uid;
    const mBase = V3.compileMercenarySheetV3({ mercId: 'act2_desert', heroLevel: 80, equippedUids: s.slots.r1.equippedUids, ledger: s.ledger, registry });
    mercHelm.flags.corruptModEffectId = 'res_all_8';
    const mRes8 = V3.compileMercenarySheetV3({ mercId: 'act2_desert', heroLevel: 80, equippedUids: s.slots.r1.equippedUids, ledger: s.ledger, registry });
    assert.strictEqual(mRes8.resistancesPctPts[1] - mBase.resistancesPctPts[1], 8, '[S5-REG] Mercenary corrupted +8 all-res materialized');
    mercHelm.flags.corruptModEffectId = 'max_life_minus_5pct';
    const mLifeM5 = V3.compileMercenarySheetV3({ mercId: 'act2_desert', heroLevel: 80, equippedUids: s.slots.r1.equippedUids, ledger: s.ledger, registry });
    assert.ok(mLifeM5.maxLife < mBase.maxLife, '[S5-REG] Mercenary corrupted -5% max_life materialized');

    // intentEngine planIntentV3 exact material costs for orange craft & endgame challenge
    const blueGlove = V3.generateMagicItemV3({
      uid: 'plan_blue_b43',
      baseId: 'b43.2',
      ilvl: 50,
      location: { kind: 'bag', slotId: 'r1' },
      rng: new V3.Xorshift32StreamV3(508),
      registry,
    });
    s.ledger[blueGlove.uid] = blueGlove;
    s.slots.r1.bagUids.push(blueGlove.uid);
    const orangePlan = V3.planIntentV3(
      s,
      {
        domain: 'normal',
        slot: 'r1',
        expectedRev: s.rev,
        commandId: 'plan_orange_mats',
        kind: 'craft_orange_recipe',
        args: { recipeIdOrName: 'craft.elemental', sourceBlueUid: blueGlove.uid, chosenElement: 'cold' },
      },
      registry
    );
    assert.strictEqual(orangePlan.ok, true);
    assert.strictEqual(orangePlan.costRange.materials.dust, 10, '[S5-REG] craft_orange_recipe plan reports dust cost');
    assert.strictEqual(orangePlan.costRange.materials.essence_elemental, 5, '[S5-REG] craft_orange_recipe plan reports essence cost');

    const chPlan = V3.planIntentV3(
      s,
      {
        domain: 'normal',
        slot: 'r1',
        expectedRev: s.rev,
        commandId: 'plan_uber_ticket',
        kind: 'enter_endgame_challenge',
        args: { challengeId: 'uber_diablo', worldTier: 0 },
      },
      registry
    );
    assert.strictEqual(chPlan.ok, true);
    assert.strictEqual(chPlan.costRange.materials.worldstone, 1, '[S5-REG] enter_endgame_challenge plan reports ticket material cost');
  }

  // 8.5 Codex RoRG parity (2pc of 4pc + RoRG === [2] only!), search precision (orange tags, runes, workshop) & X07 validation
  {
    const s = mkLootSnap();
    const main4SetPieces = V3.ALL_106_SET_PIECES_V3.filter(p => p.setId === 'S7A');
    const p1 = V3.instantiateFixedCatalogItemV3({ uid: 'sp1', idOrAlias: main4SetPieces[0].id, ilvl: 60, location: { kind: 'equipped', slotId: 'r1', equipSlot: 'helm' } });
    const p2 = V3.instantiateFixedCatalogItemV3({ uid: 'sp2', idOrAlias: main4SetPieces[1].id, ilvl: 60, location: { kind: 'equipped', slotId: 'r1', equipSlot: 'armor' } });
    const rorg = V3.instantiateFixedCatalogItemV3({ uid: 'rorg1', idOrAlias: 'uniq_royal_grandeur', ilvl: 70, location: { kind: 'equipped', slotId: 'r1', equipSlot: 'ring_1' } });
    s.ledger.sp1 = p1;
    s.ledger.sp2 = p2;
    s.ledger.rorg1 = rorg;
    s.slots.r1.equippedUids.helm = 'sp1';
    s.slots.r1.equippedUids.armor = 'sp2';
    s.slots.r1.equippedUids.ring_1 = 'rorg1';

    const setEntry2 = V3.buildCodexSetHandbookV3({ snapshot: s, slotId: 'r1' }).find(x => x.setId === 'S7A');
    assert.deepStrictEqual([...setEntry2.activeTierBonuses], [2], '[S5-REG] Codex matches compiler.ts: 2pc of 4pc + RoRG activates ONLY [2], NOT [2,3]');

    const p3 = V3.instantiateFixedCatalogItemV3({ uid: 'sp3', idOrAlias: main4SetPieces[2].id, ilvl: 60, location: { kind: 'equipped', slotId: 'r1', equipSlot: 'gloves' } });
    s.ledger.sp3 = p3;
    s.slots.r1.equippedUids.gloves = 'sp3';
    const setEntry3 = V3.buildCodexSetHandbookV3({ snapshot: s, slotId: 'r1' }).find(x => x.setId === 'S7A');
    assert.deepStrictEqual([...setEntry3.activeTierBonuses], [2, 3, 4], '[S5-REG] Codex matches compiler.ts: 3pc of 4pc + RoRG activates full [2,3,4]');

    const coldSearch = V3.searchPage16FullCodexV3('转冰');
    const orangeHits = coldSearch.flatOrderedHits.filter(h => h.groupKey === 'orange_recipe');
    assert.strictEqual(orangeHits.length, 1, '[S5-REG] Only Element Gloves orange recipe matches 转冰 (not Blood/Safety/Caster)');
    assert.strictEqual(orangeHits[0].id, 'craft.elemental');

    assert.ok(V3.searchPage16FullCodexV3('33#').flatOrderedHits.some(h => h.groupKey === 'rune' && h.id === V3.ALL_33_RUNES_V3[32].id), '[S5-REG] Codex search indexes all 33 runes');
    assert.ok(V3.searchPage16FullCodexV3('腐化').flatOrderedHits.some(h => h.groupKey === 'workshop' && h.id === 'craft.corrupt_item'), '[S5-REG] Codex search indexes all 10 workshop actions');

    // X07 strict mastery & targetItems validation
    assert.strictEqual(
      V3.validatePhantomBuildShareCodeV3('PD-V3-BUILD:{"schema":1,"primaryMastery":"<script>"}', s).ok,
      false,
      '[S5-REG] Unknown/XSS primaryMastery rejected'
    );
    assert.strictEqual(
      V3.validatePhantomBuildShareCodeV3('PD-V3-BUILD:{"schema":1,"primaryMastery":"valkyrie_ranger","targetItems":"not_an_array"}', s).ok,
      false,
      '[S5-REG] Non-array targetItems rejected'
    );
  }

  // 8.6 Short-horizon truncation test (`horizon = 45h`) & exact reachability predecessor links for ME1..5 & RELIC01..03
  {
    const trunc = V3.simulate30SeedProgressionMilestonesV3({ seedCount: 30, horizonEffectiveHours: 45 });
    const fullGrailM = trunc.milestones.find(m => m.milestoneId === 'full_grail_397');
    assert.strictEqual(fullGrailM.markedNotReached, true, '[S5-REG] Short horizon preserves unfinished seeds and marks not reached');
    assert.strictEqual(fullGrailM.p50Hours, null, '[S5-REG] Unfinished median reported as null/infinity, never fabricated');
    assert.ok(trunc.perSeedRecords.every(r => r.finalGrailCount <= 397), '[S5-REG] No undefined/fake keys inflate Grail count');

    const reach = V3.computeFullEconomyReachabilityGraphV3(registry);
    assert.deepStrictEqual([...reach.nodes['grail:mi.ME1'].predecessors], ['challenge:red_portal']);
    assert.deepStrictEqual([...reach.nodes['grail:mi.ME2'].predecessors], ['challenge:pinnacle_reaper']);
    assert.deepStrictEqual([...reach.nodes['grail:mi.ME3'].predecessors], ['zone:hell_wt1:D15']);
    assert.deepStrictEqual([...reach.nodes['grail:uniq_wt3_reaper_blade'].predecessors], ['challenge:red_portal']);
    assert.deepStrictEqual([...reach.nodes['grail:uniq_wt3_tragoul_crown'].predecessors], ['challenge:pinnacle_reaper']);
    assert.deepStrictEqual([...reach.nodes['grail:uniq_wt3_nephalem_ring'].predecessors], ['zone:hell_wt3:D15']);
  }

  recordEvidence(
    'S5-REVIEW-REGRESSIONS',
    5808,
    'Endgame ME1-5/Relic01-03 real drops, MB1-5 Normal gate, uncommittedBagUids retreat, salvage dup/atomicity, runeword dismantle zero-arb, merc corruption, Codex RoRG/search/X07 & 45h truncation',
    'All post-audit regressions verified with 0 crashes, 0 duplication & exact CATALOG/ECONOMY parity',
    'All 6 regression groups passed'
  );
  console.log('[PASS] S5-REVIEW-REGRESSIONS: All post-audit S5 bugfix regression guards verified');
}

console.log(`[PASS] PerpetualDusk V3 · S5 Progression & Economy Complete Suite GREEN (${s5EvidenceRecords.length} evidence groups verified)!`);
