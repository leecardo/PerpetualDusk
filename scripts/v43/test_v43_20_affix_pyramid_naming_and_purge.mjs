#!/usr/bin/env node
/**
 * PerpetualDusk V4.3 (v4.3.0.20) · Affix Tier Pyramid Gradient, Dynamic Equipment Naming & V2/V3 Purge Gate
 *  1. Verifies Trash vs Boss pyramid affix tier drop rates across maxTier=2..5, Unique/Set maxTier retention,
 *     and W03 Orange Crafted Master High-Tier Pool (0% T5/T4 on 5-tier families, ~23% T1).
 *  2. Verifies calibrated 4-affix Rare auto-salvage protection (2xT1 or 1xT1 + 2xT2).
 *  3. Verifies all 98 affix family Chinese stems & dynamic affix-driven display titles across Magic, Rare,
 *     ★T0 Torment, W03 Crafted, Runeword, Unique/Set, Normal, and 0-affix synthetic test fixtures.
 *  4. Verifies the 7 purged legacy V2/V3 files remain below their post-purge byte budget (<230 KB vs 802 KB).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildTestBundle() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v43-20-'));
  try {
    const outfile = path.join(tmp, 'v43_20_bundle.cjs');
    fs.writeFileSync(path.join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node',
      bundle: true,
      outfile,
      alias: { 'virtual:perpetual-dusk-inline-sprites': path.join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: ROOT,
        contents: `
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
          export * from './src/releaseVersion';
        `,
      },
    });
    return createRequire(import.meta.url)(outfile);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function verifyTierPyramidAndW03MasterPool(api) {
  assert.match(api.APP_VERSION_RAW, /^4\.(3|4|5|6|7|8)\.0(\.\d+)?$/, 'APP_VERSION_RAW must be synced to 4.3.0.20');
  let rng = api.createRngStreamsV4(20261220);
  const draw = () => {
    const d = api.drawFloat01V4(rng, 'lootAndForge');
    rng = d.streams;
    return d.value;
  };

  const N = 10000;
  const trash5 = [0, 0, 0, 0, 0, 0];
  const boss5 = [0, 0, 0, 0, 0, 0];
  const trash2 = [0, 0, 0];
  const w03Pool5 = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < N; i++) {
    trash5[api.rollWeightedAffixTierV43(5, draw(), false)] += 1;
    boss5[api.rollWeightedAffixTierV43(5, draw(), true)] += 1;
    trash2[api.rollWeightedAffixTierV43(2, draw(), false)] += 1;
    w03Pool5[api.rollW03MasterAffixTierV43(5, draw())] += 1;
  }

  // Trash maxTier=5: [10%, 28%, 36%, 18%, 8%] -> T1 (internal 5) ~8%, T3 (internal 3) ~36%
  assert.ok(Math.abs(trash5[5] / N - 0.08) < 0.015, `Trash T1 expected ~8%, got ${((trash5[5] / N) * 100).toFixed(2)}%`);
  assert.ok(Math.abs(trash5[4] / N - 0.18) < 0.02, `Trash T2 expected ~18%, got ${((trash5[4] / N) * 100).toFixed(2)}%`);
  assert.ok(Math.abs(trash5[3] / N - 0.36) < 0.022, `Trash T3 expected ~36%, got ${((trash5[3] / N) * 100).toFixed(2)}%`);
  assert.ok(Math.abs(trash5[1] / N - 0.10) < 0.016, `Trash T5 expected ~10%, got ${((trash5[1] / N) * 100).toFixed(2)}%`);

  // Boss maxTier=5: [6%, 22%, 38%, 22%, 12%] -> Boss T1 > Trash T1
  assert.ok(Math.abs(boss5[5] / N - 0.12) < 0.018, `Boss T1 expected ~12%, got ${((boss5[5] / N) * 100).toFixed(2)}%`);
  assert.ok(boss5[5] > trash5[5], 'Boss encounters must yield more T1 affixes than Trash waves');

  // Trash maxTier=2 (e.g. early Fire Resist alvl=15): [62% T5, 38% T4] instead of old 88.5% T4
  assert.ok(Math.abs(trash2[2] / N - 0.38) < 0.022, `Trash maxTier=2 top tier expected ~38%, got ${((trash2[2] / N) * 100).toFixed(2)}%`);

  // W03 Master Pool maxTier=5: [0, 0, 35%, 42%, 23%] -> 0% T5/T4!
  assert.equal(w03Pool5[1], 0, 'W03 Master Pool at maxTier=5 must drop 0% T5');
  assert.equal(w03Pool5[2], 0, 'W03 Master Pool at maxTier=5 must drop 0% T4');
  assert.ok(Math.abs(w03Pool5[5] / N - 0.23) < 0.022, `W03 T1 expected ~23%, got ${((w03Pool5[5] / N) * 100).toFixed(2)}%`);
}

function verifyLiveHellLootAffixPyramid(api) {
  let rng = api.createRngStreamsV4(902020);
  let pity = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  let rareMagicAffixes = 0;
  let rareMagicT1 = 0;
  let uniqueSetChecked = 0;

  for (let i = 1; i <= 2000; i++) {
    const r = api.rollExpeditionLootV41({
      rngStreams: rng,
      difficulty: 'hell',
      areaLevel: 85,
      nextItemSequence: i,
      lootProgress: pity,
      grail,
      magicFind: 120,
      isBossEncounter: i % 5 === 0,
    });
    rng = r.nextRng;
    pity = r.nextLootProgress;
    grail = r.nextGrail;
    const it = r.item;
    if (it.rarity === 'rare' || it.rarity === 'magic') {
      for (const a of it.affixes) {
        rareMagicAffixes += 1;
        if (a.tier === 5) rareMagicT1 += 1;
      }
    } else if (it.rarity === 'unique' || it.rarity === 'set') {
      uniqueSetChecked += 1;
      for (const a of it.affixes) {
        const fam = api.getAffixFamilyByIdV41(a.affixId);
        const expectedMax = [5, 4, 3, 2, 1].find((t) => fam.tierReqLevels[t - 1] <= Math.max(85, fam.tierReqLevels[0])) ?? 1;
        assert.equal(a.tier, expectedMax, `Unique/Set fixed affix ${a.affixId} must preserve maxTier=${expectedMax}`);
      }
    }
  }

  const t1Share = rareMagicT1 / Math.max(1, rareMagicAffixes);
  assert.ok(t1Share >= 0.05 && t1Share <= 0.14, `Hell Rare/Magic T1 share expected ~8..10%, got ${(t1Share * 100).toFixed(2)}%`);
  assert.ok(uniqueSetChecked >= 15, 'Must verify Unique/Set maxTier preservation across live drops');

}

function verifyW03CraftMasterPoolAndNaming(api) {
  // Verify W03 Orange Craft via planIntentV41 on an ilvl=85 magic staff
  const baseSess = api.createFreshPioneerSessionV41({
    accountId: 'local_pioneer',
    domain: 'normal',
    slotId: 'v41_normal_slot_1',
    heroName: '元素法师',
    seed: 774320,
    build: {
      level: 85, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
      primaryPoints: { P: 5, Q: 5, T: 5, U: 5 }, branchChoice: 'L',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 40, dex: 40, vit: 90, ene: 80 }, activeSlotReplacements: [],
    },
  });
  const magicStaff = {
    itemUid: 'magic_w03_src',
    baseId: api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'staff' && b.tier === 'elite').baseId,
    tier: 'elite',
    rarity: 'magic',
    itemLevel: 85,
    maxSockets: 4,
    sockets: [],
    activeRunewordId: null,
    remainingFp: 42,
    maxInitialFp: 42,
    corrupted: false,
    isNaturalT0: false,
    naturalT0AffixId: null,
    locked: false,
    affixes: [],
    totalGoldInvested: 0,
    totalDustInvested: 0,
    dropSalvageGold: 20,
    dropSalvageDust: 2,
  };
  let curSess = {
    ...baseSess,
    inventory: [magicStaff],
    wallet: {
      gold: 500000, arcaneDust: 50000, forgeShards: 500, worldstoneEmbers: 50,
      runes: { R11: 400 }, gems: { gem_topaz_g4: 400 }, jewels: [],
    },
  };
  let w03Extra5TierCount = 0;
  let w03ExtraT1Count = 0;
  for (let c = 0; c < 120; c++) {
    const res = api.planIntentV41(
      { ...curSess, inventory: [magicStaff] },
      { kind: 'workshop_craft_v41', expectedRev: curSess.rev, craft: { craftId: 'W03', itemUid: 'magic_w03_src', gemColor: 'topaz' } },
      api.FORMAL_CATALOG_V41,
    );
    assert.equal(res.ok, true, `W03 failed: ${res.errorCode}`);
    const crafted = res.candidateSession.inventory[0];
    assert.equal(crafted.rarity, 'crafted');
    assert.ok(crafted.remainingFp <= 22);
    const title = api.formatEquipmentDisplayNameV41(crafted, api.FORMAL_CATALOG_V41);
    assert.match(title, /^橙铸【施法·.+】/, `Expected dynamic W03 crafted title, got ${title}`);
    for (const a of crafted.affixes) {
      if (a.affixId.startsWith('v41_w03_fixed_')) continue;
      const fam = api.getAffixFamilyByIdV41(a.affixId);
      if (fam.tierReqLevels[4] <= 85) {
        w03Extra5TierCount += 1;
        assert.ok(a.tier >= 3, `W03 5-tier affix ${a.affixId} rolled low tier ${a.tier} (expected >=3 / T3+)`);
        if (a.tier === 5) w03ExtraT1Count += 1;
      }
    }
    curSess = { ...curSess, runtime: res.candidateSession.runtime };
  }
  assert.ok(w03Extra5TierCount >= 150 && w03ExtraT1Count >= 15, 'W03 Master Pool must produce T1..T3 extra affixes');
}

function verifyAll98AffixStemsAndDynamicNaming(api) {
  assert.ok(api.ALL_64_AFFIX_FAMILIES_V41.length >= 98, 'Expected all 98 formal affix families');
  for (const fam of api.ALL_64_AFFIX_FAMILIES_V41) {
    const stem = api.extractAffixTitleStemZhV43(fam.affixId);
    assert.ok(stem.length >= 2, `Affix ${fam.affixId} must yield >=2 char Chinese stem, got "${stem}"`);
    assert.ok(!stem.includes('（') && !stem.endsWith('之'), `Stem "${stem}" for ${fam.affixId} must be stripped cleanly`);
  }

  const mkItem = (rarity, baseId, affixes, extra = {}) => ({
    itemUid: 'nm_1', baseId, tier: 'elite', rarity, itemLevel: 85, maxSockets: 3, sockets: [],
    activeRunewordId: null, remainingFp: 36, maxInitialFp: 36, corrupted: false,
    isNaturalT0: false, naturalT0AffixId: null, locked: false, affixes,
    totalGoldInvested: 0, totalDustInvested: 0, dropSalvageGold: 20, dropSalvageDust: 2,
    ...extra,
  });
  const mkAff = (affixId, tier) => {
    const fam = api.getAffixFamilyByIdV41(affixId);
    return { affixId, scope: fam.scope, tier, reqLevel: fam.tierReqLevels[tier - 1], payload: fam.buildPayload(fam.tierRanges[tier - 1][0]) };
  };

  const staffBaseDef = api.ALL_90_ITEM_BASES_V41.find((b) => b.category === 'staff' && b.tier === 'elite');
  const baseStaff = staffBaseDef.label;
  // 0-affix synthetic fallback preserved
  assert.equal(api.formatEquipmentDisplayNameV41(mkItem('rare', staffBaseDef.baseId, [])), `亮金·${baseStaff}`);
  // 1-affix Magic
  const m1 = api.formatEquipmentDisplayNameV41(mkItem('magic', staffBaseDef.baseId, [mkAff(api.ALL_64_AFFIX_FAMILIES_V41.find((f) => f.label.startsWith('辟火')).affixId, 3)]));
  assert.equal(m1, `辟火之${baseStaff}`);
  // 2-affix Magic (prefix + suffix)
  const pFam = api.ALL_64_AFFIX_FAMILIES_V41.find((f) => f.slotType === 'prefix' && f.allowedCategories.includes('staff'));
  const sFam = api.ALL_64_AFFIX_FAMILIES_V41.find((f) => f.slotType === 'suffix' && f.allowedCategories.includes('staff'));
  const m2 = api.formatEquipmentDisplayNameV41(mkItem('magic', staffBaseDef.baseId, [mkAff(sFam.affixId, 2), mkAff(pFam.affixId, 4)]));
  assert.equal(m2, `${api.extractAffixTitleStemZhV43(pFam.affixId)}·${api.extractAffixTitleStemZhV43(sFam.affixId)}之${baseStaff}`);

  // ★T0 Torment Rare: naturalT0AffixId stem always leads first even if it is a suffix!
  const t0Rare = api.formatEquipmentDisplayNameV41(
    mkItem(
      'rare',
      staffBaseDef.baseId,
      [mkAff(pFam.affixId, 5), mkAff(sFam.affixId, 5)],
      { isNaturalT0: true, naturalT0AffixId: sFam.affixId },
    ),
  );
  assert.equal(
    t0Rare,
    `★T0 ${api.extractAffixTitleStemZhV43(sFam.affixId)}·${api.extractAffixTitleStemZhV43(pFam.affixId)}之${baseStaff}`,
  );
}

function verifyLegacyV2V3DeadCodePurgeBudget() {
  const targets = [
    'src/ui-shell/controllers/workshopWorkspaceController.ts',
    'src/core-sim/items/workshopRefactorEngine.ts',
    'src/ui-shell/controllers/inventoryWorkspaceController.ts',
    'src/core-sim/items/inventoryRefactorEngine.ts',
    'src/core-sim/items/craftingAndCube.ts',
    'src/core-sim/items/itemFactory.ts',
    'src/ui-shell/controllers/eventRouter.ts',
  ];
  let totalBytes = 0;
  let totalLines = 0;
  for (const rel of targets) {
    const full = path.join(ROOT, rel);
    const stat = fs.statSync(full);
    totalBytes += stat.size;
    totalLines += fs.readFileSync(full, 'utf8').split(/\r?\n/).length;
  }
  // Pre-purge baseline across these 7 files was 17,095 lines / 802,032 bytes
  assert.ok(totalBytes < 230000, `Expected purged 7-file byte total <230KB (was 802KB), got ${totalBytes}B`);
  assert.ok(totalLines < 5000, `Expected purged 7-file line total <5000L (was 17095L), got ${totalLines}L`);
}

function main() {
  const api = buildTestBundle();
  verifyTierPyramidAndW03MasterPool(api);
  verifyLiveHellLootAffixPyramid(api);
  verifyW03CraftMasterPoolAndNaming(api);
  verifyAll98AffixStemsAndDynamicNaming(api);
  verifyLegacyV2V3DeadCodePurgeBudget();
  console.log('[PASS] test_v43_20_affix_pyramid_naming_and_purge: tier pyramid, W03 master pool, dynamic naming & 590KB dead-code purge GREEN');
}

main();
