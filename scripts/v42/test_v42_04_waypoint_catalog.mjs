#!/usr/bin/env node
/**
 * PerpetualDusk V4.2.0.4 · Waypoint & Special Realm Catalog Verification (M03 Data)
 * Covers: 20 maps x 3 difficulties, TZ caps (WT0..WT3 -> 96..99), virtual nodes,
 * act/waypoint/TZ unlocks, 18 MI reverse lookups, material sources & 5 special realms.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'pd-v42-04-'));
const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));

try {
  const outfile = join(tmp, 'catalog.cjs');
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    stdin: {
      resolveDir: root,
      contents: `
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export { buildVirtualWaypointNodeV4, generate15LayerDagV4, HELL_TORMENT_OATHS_V4 } from './src/core-sim/v4/hostSession/shellDagAndSlotsV4';
        export { ensureSlotWaypointFields } from './src/core-sim/formulas/statsAndPierce';
        export { WAYPOINT_HUNT_ZONES } from './src/core-sim/data/index';
        export { V4_ELEMENTS } from './src/core-sim/v4/contracts/elements';
        export { ALL_18_MONSTER_INFREQUENTS_V41 } from './src/core-sim/v4/itemization/monsterInfrequents18V41';
        export * as fixture from './scripts/v42/fixturesV42';
      `,
    },
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    platform: 'node',
    bundle: true,
    outfile,
  });

  const api = createRequire(import.meta.url)(outfile);
  const atlas = readJson('src/render-stage/assets/spriteAtlasMeta.json');
  const affixesJson = readJson('src/core-sim/data/affixes.json');

  // 1. Single-source invariants
  assert.equal('WAYPOINT_HUNT_ZONES' in affixesJson, false, 'affixes.json must not keep stale WAYPOINT_HUNT_ZONES');
  assert.equal(api.WAYPOINT_HUNT_ZONES, api.WAYPOINT_HUNT_ZONES_V42, 'data/index WAYPOINT_HUNT_ZONES must alias V42 catalog');
  assert.equal(api.WAYPOINT_HUNT_ZONES_V42.length, 20);
  assert.equal(api.WAYPOINT_WAVE_COUNT_V42, 5);
  assert.equal(new Set(api.WAYPOINT_HUNT_ZONES_V42.map((w) => w.waypointId)).size, 20);

  for (const act of [1, 2, 3, 4, 5]) {
    const byAct = api.getWaypointsByActV42(act);
    assert.equal(byAct.length, 4, `Act ${act} must have 4 waypoints`);
  }

  // 2. Exact 20 x 3 level matrix from 01 §1.2 (including all 5 numerical corrections)
  const expectedLevels = {
    wp_a1_pit: [7, 36, 85],
    wp_a1_crypt: [9, 37, 68],
    wp_a1_countess: [7, 37, 72],
    wp_a1_andariel: [10, 38, 75],
    wp_a2_tunnels: [13, 42, 85],
    wp_a2_sun_arena: [15, 43, 79],
    wp_a2_arcane: [15, 44, 79],
    wp_a2_duriel: [16, 44, 80],
    wp_a3_flayer_mire: [21, 46, 84],
    wp_a3_kurast_outpost: [19, 47, 85],
    wp_a3_travincal: [20, 48, 83],
    wp_a3_mephisto: [22, 49, 84],
    wp_a4_sanctum_cloister: [24, 51, 85],
    wp_a4_astral_plains: [25, 52, 85],
    wp_a4_river: [26, 53, 85],
    wp_a4_diablo: [28, 54, 85],
    wp_a5_ancients_cavern: [30, 56, 85],
    wp_a5_nihlathak: [32, 57, 85],
    wp_a5_worldstone: [33, 58, 85],
    wp_a5_baal: [34, 59, 85],
  };

  const hell85Ids = [];
  const validElements = new Set(api.V4_ELEMENTS);
  for (const wp of api.WAYPOINT_HUNT_ZONES_V42) {
    const exp = expectedLevels[wp.waypointId];
    assert.ok(exp, `Unexpected waypointId: ${wp.waypointId}`);
    assert.deepEqual([wp.levels.normal, wp.levels.nightmare, wp.levels.hell], exp, wp.waypointId);
    assert.equal(wp.id, wp.waypointId);
    assert.equal(wp.name, wp.label);
    if (wp.levels.hell === 85) hell85Ids.push(wp.waypointId);
    assert.ok(wp.noImmuneElements.length >= 1, `${wp.waypointId} needs noImmuneElements`);
    for (const elem of wp.noImmuneElements) assert.ok(validElements.has(elem), `${wp.waypointId} bad elem ${elem}`);
    assert.ok(wp.monsterIds.length >= 2, `${wp.waypointId} needs resident monsters`);
    assert.equal(wp.xpMult, wp.waypointId === 'wp_a5_worldstone' ? 1.55 : 1);
    for (const q of ['hd2d', 'fc8']) {
      assert.ok(atlas[`${q}_stages`][wp.stageKey], `Missing ${q}_stages/${wp.stageKey} for ${wp.waypointId}`);
      if (wp.boss) assert.ok(atlas[`${q}_units`][wp.boss.spriteKey], `Missing ${q}_units/${wp.boss.spriteKey}`);
    }
  }
  assert.equal(hell85Ids.length, 11, 'Must have 11 Hell Lv.85 waypoints');
  assert.equal(api.getWaypointByIdV42('wp_a3_flayer_mire').wavePackSize, 6);

  // 3. Fixture parity with v4.2.0.1 contracts
  const cryptWp = api.getWaypointByIdV42('wp_a1_crypt');
  assert.deepEqual(api.toWaypointV42Projection(cryptWp), api.fixture.waypoint);
  assert.deepEqual(
    api.buildWaypointLootContextBaseV42({
      waypointId: 'wp_a1_crypt', difficulty: 'hell', effectiveAreaLevel: 68,
      isFinalWave: true, miDropMult: 1, wsBonusMult: 1,
    }),
    api.fixture.wave.lootContextV42,
  );
  const nonFinalCtx = api.buildWaypointLootContextBaseV42({
    waypointId: 'wp_a1_crypt', difficulty: 'hell', effectiveAreaLevel: 68, isFinalWave: false,
  });
  assert.equal(nonFinalCtx.namedMiCatalogIds, undefined, 'Non-final wave must not carry namedMiCatalogIds');
  assert.equal(
    api.buildWaypointLootContextBaseV42({
      waypointId: 'wp_a3_flayer_mire', difficulty: 'normal', effectiveAreaLevel: 21, isFinalWave: true,
    }).specialtyBias.allowG4Gem,
    undefined,
  );
  assert.equal(
    api.buildWaypointLootContextBaseV42({
      waypointId: 'wp_a3_flayer_mire', difficulty: 'hell', effectiveAreaLevel: 84, isFinalWave: true,
    }).specialtyBias.allowG4Gem,
    true,
  );

  // 4. Virtual node across all 20 maps x 3 difficulties (no linear formula!)
  for (const diff of ['normal', 'nightmare', 'hell']) {
    for (const wp of api.WAYPOINT_HUNT_ZONES_V42) {
      const sl = {
        seasonId: 'pioneer_s1', startMode: 'pure_zero_legacy_lv1', level: 85,
        difficulty: diff, clearedDifficulties: [diff], activeWaypointId: wp.waypointId,
        battleTrackMode: 'waypoint',
      };
      const node = api.buildVirtualWaypointNodeV4(sl);
      assert.equal(node.nodeId, wp.waypointId);
      assert.equal(node.waypointId, wp.waypointId);
      assert.equal(node.act, wp.act);
      assert.equal(node.lvl, wp.levels[diff], `${wp.waypointId}@${diff}`);
      assert.equal(node.stageKey, wp.stageKey);
      assert.deepEqual(node.noImmuneElements, wp.noImmuneElements);
      assert.deepEqual(node.monsterIds, wp.monsterIds);
      assert.deepEqual(node.namedMiCatalogIds, wp.namedMiCatalogIds);
      assert.equal(node.xpMult, wp.xpMult);
      assert.equal(node.isDirectWaypoint, true);
    }
  }

  // 5. TZ boundaries & WT0..WT3 caps (96/97/98/99)
  assert.deepEqual(
    api.HELL_TORMENT_OATHS_V4.map((o) => o.tzCap),
    [0, 1, 2, 3].map((t) => api.getTzLevelCapV42('hell', t)),
  );
  assert.equal(api.getTzLevelCapV42('normal', 3), 45);
  assert.equal(api.getTzLevelCapV42('nightmare', 3), 74);

  // Hell WT0..WT3 Lv.99 in TZ Act 5 -> 96/97/98/99
  for (const [tier, expectedCap] of [[0, 96], [1, 97], [2, 98], [3, 99]]) {
    const r = api.resolveWaypointLevelsV42({
      waypointId: 'wp_a5_worldstone', difficulty: 'hell', tormentTier: tier,
      heroLevel: 99, tzUnlocked: true, activeTerrorAct: 5,
    });
    assert.equal(r.isTz, true);
    assert.equal(r.baseLevel, 85);
    assert.equal(r.effectiveLevel, expectedCap);
    assert.equal(r.dropLevel, expectedCap);
  }

  // Non-TZ type:'tz' map must NOT become TZ when activeTerrorAct differs or TZ is locked
  const notRotated = api.resolveWaypointLevelsV42({
    waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 3,
    heroLevel: 99, tzUnlocked: true, activeTerrorAct: 2,
  });
  assert.equal(notRotated.isTz, false);
  assert.equal(notRotated.effectiveLevel, 85);

  const tzLockedRes = api.resolveWaypointLevelsV42({
    waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 3,
    heroLevel: 99, tzUnlocked: false, activeTerrorAct: 1,
  });
  assert.equal(tzLockedRes.isTz, false);
  assert.equal(tzLockedRes.effectiveLevel, 85);

  // TZ never reduces below baseLevel; normal/nightmare cap at 45/74
  const lowHeroTz = api.resolveWaypointLevelsV42({
    waypointId: 'wp_a1_pit', difficulty: 'hell', tormentTier: 3,
    heroLevel: 70, tzUnlocked: true, activeTerrorAct: 1,
  });
  assert.equal(lowHeroTz.isTz, true);
  assert.equal(lowHeroTz.effectiveLevel, 85);

  const lowCryptTz = api.resolveWaypointLevelsV42({
    waypointId: 'wp_a1_crypt', difficulty: 'hell', tormentTier: 3,
    heroLevel: 70, tzUnlocked: true, activeTerrorAct: 1,
  });
  assert.equal(lowCryptTz.effectiveLevel, 72);

  const normTzCap = api.resolveWaypointLevelsV42({
    waypointId: 'wp_a1_pit', difficulty: 'normal', heroLevel: 60, tzUnlocked: true, activeTerrorAct: 1,
  });
  assert.equal(normTzCap.effectiveLevel, 45);

  const nmTzCap = api.resolveWaypointLevelsV42({
    waypointId: 'wp_a5_baal', difficulty: 'nightmare', heroLevel: 85, tzUnlocked: true, activeTerrorAct: 5,
  });
  assert.equal(nmTzCap.effectiveLevel, 74);

  const normUnder = api.resolveWaypointLevelsV42({
    waypointId: 'wp_a3_flayer_mire', difficulty: 'normal', heroLevel: 12, tzUnlocked: false, activeTerrorAct: 3,
  });
  assert.equal(normUnder.effectiveLevel, 21);
  assert.equal(normUnder.dropLevel, 14);

  // 6. Unlock rules: per-difficulty D3/D6/D9/D12/D15, TZ unlock, pioneer vs sandbox, invalid activeWaypointId
  const freshPioneer = {
    seasonId: 'pioneer_s1', startMode: 'pure_zero_legacy_lv1', level: 1,
    difficulty: 'normal', unlockedDifficulties: ['normal'], clearedDifficulties: [],
    questRewards: { completed: [] }, dagNodes: api.generate15LayerDagV4(101, 'normal'),
    battleTrackMode: 'waypoint', activeWaypointId: 'wp_a5_baal',
  };
  const freshInfo = api.ensureSlotWaypointFields(freshPioneer);
  assert.deepEqual(freshInfo.unlockedActs, []);
  assert.equal(freshPioneer.battleTrackMode, 'expedition');
  assert.equal(api.isTerrorZoneUnlockedForSlotV42(freshPioneer, 'normal'), false);
  assert.equal(api.isWaypointUnlockedForSlotV42(freshPioneer, 'wp_a1_pit', 'normal').unlocked, false);

  for (const [depth, expectedActs] of [[3, [1]], [6, [1, 2]], [9, [1, 2, 3]], [12, [1, 2, 3, 4]], [15, [1, 2, 3, 4, 5]]]) {
    const bossNode = freshPioneer.dagNodes.find((n) => n.type === 'boss' && n.depth === depth);
    bossNode.cleared = true;
    assert.deepEqual(api.resolveUnlockedActsForSlotV42(freshPioneer, 'normal'), expectedActs);
    assert.equal(api.isTerrorZoneUnlockedForSlotV42(freshPioneer, 'normal'), depth === 15);
    assert.deepEqual(api.resolveUnlockedActsForSlotV42(freshPioneer, 'nightmare'), []);
    assert.deepEqual(api.resolveUnlockedActsForSlotV42(freshPioneer, 'hell'), []);
  }

  // Pioneer Lv.85 in Hell must NOT get sandbox auto-unlock
  const hellPioneer = {
    seasonId: 'pioneer_s1', startMode: 'pure_zero_legacy_lv1', level: 85,
    difficulty: 'hell', clearedDifficulties: ['normal', 'nightmare'],
    questRewards: { completed: ['normal:d15', 'nightmare:d15', 'hell:d3'] },
    activeWaypointId: 'wp_invalid_id',
  };
  const hpInfo = api.ensureSlotWaypointFields(hellPioneer);
  assert.deepEqual(hpInfo.unlockedActs, [1]);
  assert.equal(hellPioneer.activeWaypointId, 'wp_a1_pit', 'Invalid waypointId must fall back to unlocked act');
  assert.equal(api.isWaypointUnlockedForSlotV42(hellPioneer, 'wp_a1_andariel', 'hell').unlocked, true);
  assert.equal(api.isWaypointUnlockedForSlotV42(hellPioneer, 'wp_a2_tunnels', 'hell').unlocked, false);
  assert.equal(api.isTerrorZoneUnlockedForSlotV42(hellPioneer, 'nightmare'), true);
  assert.equal(api.isTerrorZoneUnlockedForSlotV42(hellPioneer, 'hell'), false);

  // Endgame sandbox Lv.88 unlocks acts but Hell TZ still requires Hell D15
  const sandbox = {
    seasonId: 'standard', startMode: 'lv88_endgame', level: 88,
    difficulty: 'hell', clearedDifficulties: ['normal', 'nightmare'],
    questRewards: { completed: ['normal:d15', 'nightmare:d15'] },
  };
  assert.deepEqual(api.resolveUnlockedActsForSlotV42(sandbox, 'hell'), [1, 2, 3, 4, 5]);
  assert.equal(api.isTerrorZoneUnlockedForSlotV42(sandbox, 'hell'), false);

  // 7. All 18 MI bindings, 12 bound maps, reverse source lookup & reward breakdown
  const boundMaps = api.WAYPOINT_HUNT_ZONES_V42.filter((w) => w.namedMiCatalogIds.length > 0);
  assert.equal(boundMaps.length, 15, 'Exactly 15 maps bind MIs (incl. V4.6 2C/5C/6C)');
  const perActMaps = [1, 2, 3, 4, 5].map((a) => boundMaps.filter((w) => w.act === a).length);
  const perActMis = [1, 2, 3, 4, 5].map((a) => boundMaps.filter((w) => w.act === a).reduce((s, w) => s + w.namedMiCatalogIds.length, 0));
  assert.deepEqual(perActMaps, [2, 3, 4, 4, 2]);
  assert.deepEqual(perActMis, [3, 4, 5, 6, 3]);

  for (const mi of api.ALL_18_MONSTER_INFREQUENTS_V41) {
    const sources = api.findWaypointSourcesByMiCatalogIdV42(mi.catalogId);
    assert.equal(sources.length, 1, `${mi.catalogId} must map to exactly 1 waypoint`);
    const src = sources[0];
    assert.equal(src.eligibleByDifficulty[src.minDifficulty], true, `${mi.catalogId} must be droppable at ${src.minDifficulty} in ${src.waypointId}`);
    assert.equal(src.eligibleByDifficulty.hell, true, `${mi.catalogId} must be droppable in hell`);
  }
  assert.equal(api.findWaypointSourcesByMiCatalogIdV42('v41_mi_3A_helios_staff')[0].isBossTarget, true);
  assert.equal(api.findWaypointSourcesByMiCatalogIdV42('v41_mi_5A_cantor_scepter')[0].isBossTarget, true);
  assert.deepEqual(api.getEligibleNamedMiIdsForWaypointV42('wp_a1_crypt', 'normal', 9), ['v41_mi_2A_cryptlord_wand']);
  assert.deepEqual(api.getEligibleNamedMiIdsForWaypointV42('wp_a1_crypt', 'hell', 68), ['v41_mi_2A_cryptlord_wand', 'v41_mi_8C_totem_amulet']);

  // Reward breakdown & material sources
  const countessNorm = api.getWaypointRewardBreakdownV42('wp_a1_countess', 'normal', 7);
  assert.equal(countessNorm.bossMaterialDrop.materialId, 'terror');
  assert.equal(countessNorm.bossMaterialDrop.eligibleNow, false);
  const countessHell = api.getWaypointRewardBreakdownV42('wp_a1_countess', 'hell', 72);
  assert.equal(countessHell.bossMaterialDrop.eligibleNow, true);
  const baalHell = api.getWaypointRewardBreakdownV42('wp_a5_baal', 'hell', 85);
  assert.equal(baalHell.guaranteedClearDrops.length, 1);
  assert.equal(baalHell.guaranteedClearDrops[0].amount, 1);

  for (const [mat, expectedWp] of [
    ['terror', 'wp_a1_countess'], ['hate', 'wp_a2_arcane'], ['destruction', 'wp_a5_nihlathak'],
    ['twisted', 'wp_a1_andariel'], ['charged', 'wp_a2_duriel'], ['burning', 'wp_a4_diablo'], ['festering', 'wp_a5_baal'],
    ['worldstone_ember', 'wp_a5_baal'],
  ]) {
    const res = api.findWaypointSourcesByMaterialV42(mat);
    assert.equal(res.length, 1, `Material ${mat} should have 1 primary source`);
    assert.equal(res[0].waypointId, expectedWp);
  }
  const sigilSources = api.findWaypointSourcesByMaterialV42('despair_sigil');
  assert.equal(sigilSources.length, 20);
  assert.ok(sigilSources.every((s) => s.minDifficulty === 'hell' && s.minTormentTier === 3 && s.minEffectiveAlvl === 85));

  // 8. Five special realms static specs
  assert.equal(api.ENDGAME_REALM_SPECS_V42.length, 5);
  assert.equal(api.getRealmAreaLevelV42('secret_cow', 'normal'), 32);
  assert.equal(api.getRealmAreaLevelV42('secret_cow', 'nightmare'), 61);
  assert.equal(api.getRealmAreaLevelV42('secret_cow', 'hell'), 84);
  assert.equal(api.getRealmAreaLevelV42('mini_uber', 'hell'), 86);
  assert.equal(api.getRealmAreaLevelV42('uber_tristram', 'hell'), 88);
  assert.equal(api.getRealmAreaLevelV42('wt3_pinnacle', 'hell'), 92);
  assert.equal(api.getRealmAreaLevelV42('world_dclone', 'hell'), 90);
  for (const r of api.ENDGAME_REALM_SPECS_V42) {
    assert.equal(r.allowOffline, false, `${r.realmKind} must disallow offline`);
    for (const q of ['hd2d', 'fc8']) {
      assert.ok(atlas[`${q}_stages`][r.stageKey], `Missing ${q}_stages/${r.stageKey}`);
      for (const sk of r.bossSpriteKeys) assert.ok(atlas[`${q}_units`][sk], `Missing ${q}_units/${sk}`);
      if (r.waveUnitSpriteKey) assert.ok(atlas[`${q}_units`][r.waveUnitSpriteKey], `Missing ${q}_units/${r.waveUnitSpriteKey}`);
    }
  }
  assert.deepEqual(
    api.getRealmSpecByKindV42('mini_uber').organRotation.map((o) => o.organ),
    ['horn', 'eye', 'brain'],
  );
  assert.equal(api.getRealmSpecByKindV42('secret_cow').ticket.amount, 15000);
  assert.equal(api.getRealmSpecByKindV42('wt3_pinnacle').ticket.clearEmbers, 5);
  assert.equal(api.getRealmSpecByKindV42('wt3_pinnacle').altTicket.amount, 6);
  assert.equal(api.getRealmSpecByKindV42('wt3_pinnacle').altTicket.clearEmbers, 0);

  console.log('[V4.2.0.4 GREEN] 20 waypoints x 3 diffs, TZ WT0-WT3 (96..99), unlocks, 18 MI lookups & 5 realms verified.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
