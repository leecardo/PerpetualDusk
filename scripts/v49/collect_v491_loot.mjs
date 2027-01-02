#!/usr/bin/env node
/**
 * PerpetualDusk v4.9.1 · Four-Model Loot & Grail Reproducible Collector (F, H, T, L100 + Reachability)
 * Strictly enforces check_v4_code_hygiene.mjs (<=500 lines, fn <=90 lines, nesting <=4).
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import {
  auditCatalogReachabilityV491,
  lootCampaignSeedsV491,
  lootFixedSeedsV491,
} from './v491_m00_fixtures.mjs';

function patchLootSource(path, contents, p) {
  let s = contents;
  if (!path.endsWith('lootBalancePolicyV44.ts')) return s;
  if (p.legacy490) {
    return s.replace(
      'if (difficulty !== \'hell\' || !lootContextV42 || lootContextV42.tormentTier !== 0) return false;',
      'if (true) return false;',
    );
  }
  if (p.wpBossEquipPct !== undefined) {
    s = s.replace(/HELL_WT0_WAYPOINT_BOSS_EQUIP_PCT_V491 = \d+/, `HELL_WT0_WAYPOINT_BOSS_EQUIP_PCT_V491 = ${p.wpBossEquipPct}`);
  }
  if (p.hellUniqueRate !== undefined) {
    s = s.replace(/HELL_WT0_UNIQUE_BASE_RATE_V491 = [\d.]+/, `HELL_WT0_UNIQUE_BASE_RATE_V491 = ${p.hellUniqueRate}`);
  }
  if (p.hellSetRate !== undefined) {
    s = s.replace(/HELL_WT0_SET_OR_MI_BASE_RATE_V491 = [\d.]+/, `HELL_WT0_SET_OR_MI_BASE_RATE_V491 = ${p.hellSetRate}`);
  }
  if (p.mephMult !== undefined) {
    s = s.replace(/HELL_WT0_MEPHISTO_UNIQUE_SET_MULT_V491 = [\d.]+/, `HELL_WT0_MEPHISTO_UNIQUE_SET_MULT_V491 = ${p.mephMult}`);
  }
  if (p.namedMiBase !== undefined) {
    s = s.replace(/HELL_WT0_NAMED_MI_BASE_CHANCE_V491 = [\d.]+/, `HELL_WT0_NAMED_MI_BASE_CHANCE_V491 = ${p.namedMiBase}`);
  }
  if (p.offClassMiPityCap !== undefined) {
    s = s.replace(/HELL_WT0_OFF_CLASS_MI_PITY_CAP_V491 = [\d.]+/, `HELL_WT0_OFF_CLASS_MI_PITY_CAP_V491 = ${p.offClassMiPityCap}`);
  }
  if (p.tieredGrailWeights) {
    const [ownU, ownS, sibU, sibS, offU, offS] = p.tieredGrailWeights;
    s = s
      .replace(/ownUnique: [\d.]+/, `ownUnique: ${ownU}`)
      .replace(/ownSet: [\d.]+/, `ownSet: ${ownS}`)
      .replace(/sameClassUnique: [\d.]+/, `sameClassUnique: ${sibU}`)
      .replace(/sameClassSet: [\d.]+/, `sameClassSet: ${sibS}`)
      .replace(/offClassUnique: [\d.]+/, `offClassUnique: ${offU}`)
      .replace(/offClassSet: [\d.]+/, `offClassSet: ${offS}`);
  }
  return s;
}

export const LOOT_PRESET_PATCHES_V491 = Object.freeze({
  L0: { legacy490: true },
  V491_PROD: {},
  LW: { wpBossEquipPct: 42, hellUniqueRate: 0.0038, hellSetRate: 0.0042, mephMult: 2.1, namedMiBase: 0.015, offClassMiPityCap: 2.8, tieredGrailWeights: [1.75, 2.8, 1.35, 1.6, 1.05, 1.1] },
  LR: { wpBossEquipPct: 38, hellUniqueRate: 0.0031, hellSetRate: 0.0035, mephMult: 1.85, namedMiBase: 0.0115, offClassMiPityCap: 1.6, tieredGrailWeights: [1.75, 3.0, 1.75, 3.0, 1.75, 3.0] },
});

export async function loadLootBundleV491(patchSpec = {}) {
  const dir = mkdtempSync(resolve(tmpdir(), 'v491-loot-'));
  const outfile = resolve(dir, 'loot.cjs');
  const hasPatch = Object.keys(patchSpec).length > 0;
  try {
    await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          export * from './src/core-sim/v4/foundation/rng';
          export * from './src/core-sim/v4/itemization/index';
          export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
          export * from './src/core-sim/v4/masteries/registry';
        `,
      },
      outfile, bundle: true, platform: 'node', format: 'cjs', target: 'es2022',
      plugins: hasPatch ? [{
        name: 'v491-loot-patch',
        setup(b) {
          b.onLoad({ filter: /(waveRewardsV41|lootPipelineV41|waypointAndRealmCatalogV42|targetedLootResolverV42|lootBalancePolicyV44)\.ts$/ }, ({ path }) => ({
            contents: patchLootSource(path, readFileSync(path, 'utf8'), patchSpec),
            loader: 'ts',
          }));
        },
      }] : [],
    });
    return (await import(outfile)).default;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function nearestRankQuantile(arr, q) {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => (a === null ? 1 : b === null ? -1 : a - b));
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * q) - 1))];
}

function stepSingleLootWave(m, state, step) {
  const { diff, alvl, isBoss, mf, heroClassId, masteryId, ctx } = step;
  const d = m.drawUint32V4(state.rng, 'lootAndForge');
  state.rng = d.streams;
  const rew = m.waveRewardsForContextV42({
    difficulty: diff, areaLevel: alvl, isBoss, playersCount: 1, rollByte: d.value % 100, lootContextV42: ctx,
  });
  const otherMi = [];
  if (rew.rollEquipmentDrop) {
    state.equipRolls += 1;
    const prevMiss = state.lootProgress.normalUniqueMissCount;
    const res = m.rollExpeditionLootV41({
      rngStreams: state.rng, difficulty: diff, areaLevel: alvl, nextItemSequence: ++state.seq,
      lootProgress: state.lootProgress, grail: state.grail, magicFind: mf, isBossEncounter: isBoss,
      heroClassId, heroPrimaryMasteryId: masteryId, lootContextV42: ctx,
    });
    state.rng = res.nextRng;
    state.lootProgress = res.nextLootProgress;
    const it = res.item;
    if (it.rarity === 'unique' && prevMiss + 1 >= 800) state.pityHits += 1;
    recordCatalogDrop(state, it, 'main');
    state.grail = res.nextGrail;
    if (it.rarity === 'monster_infrequent' && it.catalogRefId) otherMi.push(it.catalogRefId);
    const autoSalv = (diff !== 'normal' && (it.rarity === 'normal' || it.rarity === 'magic'))
      || ((diff === 'hell' || diff === 'torment') && it.rarity === 'rare' && !it.isNaturalT0);
    if (autoSalv) {
      state.gold += it.dropSalvageGold;
      state.dust += Math.max(1, it.dropSalvageDust);
    }
  }
  const tail = m.applySettleWaveLootV42Tail({
    rngStreams: state.rng, difficulty: diff, classId: heroClassId, areaLevel: alvl,
    uid: `t_${state.seq}`, nextItemSequence: state.seq, lootProgress: state.lootProgress, grail: state.grail,
    rollMaterialDrop: rew.rollMaterialDrop, goldGain: rew.goldGain, dustGain: rew.dustGain,
    shardGain: rew.shardGain, emberGain: rew.emberGain, otherObtainedMiIds: otherMi,
    runes: {}, gems: {}, jewels: [], relics: [], equippedRelics: [], allEquipment: [], lootContextV42: ctx,
  });
  for (const extra of tail.extraItems) recordCatalogDrop(state, extra, 'targeted_mi');
  state.rng = tail.nextRng;
  state.seq = tail.nextItemSequence;
  state.lootProgress = tail.nextLootProgress;
  state.grail = tail.nextGrail;
  state.gold += tail.goldGain;
  state.dust += tail.dustGain;
  state.waves += 1;
}

function recordCatalogDrop(state, item, channel) {
  if (!item.catalogRefId) return;
  const dup = state.seenIds.has(item.catalogRefId);
  state.seenIds.add(item.catalogRefId);
  state.totalCatalogDrops += 1;
  if (dup) state.duplicateCatalogDrops += 1;
  if (item.rarity === 'unique') state.uniqueDrops += 1;
  else if (item.rarity === 'set') state.setDrops += 1;
  else if (item.rarity === 'monster_infrequent') {
    if (channel === 'targeted_mi') state.targetedMiDrops += 1;
    else state.mainPoolMiDrops += 1;
  }
}

function createLootSimState(m, seed, preDiscoveredIds = []) {
  return {
    rng: m.createRngStreamsV4(seed),
    lootProgress: { normalUniqueMissCount: 0, highRuneMissCount: 0 },
    grail: { domain: 'normal', discoveredCatalogIds: [...preDiscoveredIds], discoveredNaturalT0Count: 0 },
    seenIds: new Set(preDiscoveredIds),
    seq: 0, waves: 0, equipRolls: 0, pityHits: 0, gold: 0, dust: 0,
    totalCatalogDrops: 0, duplicateCatalogDrops: 0,
    uniqueDrops: 0, setDrops: 0, mainPoolMiDrops: 0, targetedMiDrops: 0,
  };
}

function summarizeGrailCounts(catMap, ids, baseCount = 0) {
  let u = 0, s = 0, mi = 0;
  for (const id of ids.slice(baseCount)) {
    const e = catMap.get(id);
    if (e?.rarity === 'unique') u += 1;
    else if (e?.rarity === 'set') s += 1;
    else if (e?.rarity === 'monster_infrequent') mi += 1;
  }
  return { u, s, mi, added: ids.length - baseCount, total: ids.length, pct: +((ids.length / 187) * 100).toFixed(2) };
}

export function runModelHFixedZoneV491(m, opts = {}) {
  const masteryId = opts.masteryId ?? '2A';
  const heroClassId = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === masteryId).classId;
  const wpId = opts.wpId ?? 'wp_a3_mephisto';
  const wavesCount = opts.waves ?? 10000;
  const mf = opts.mf ?? 95;
  const waveSec = opts.waveSec ?? 2.8;
  const seeds = opts.seeds ?? lootFixedSeedsV491(30, opts.holdout);
  const catMap = new Map(m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.map((c) => [c.catalogId, c]));
  const preIds = opts.preDiscoveredCount
    ? m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.slice(0, opts.preDiscoveredCount).map((c) => c.catalogId)
    : [];
  const addedTotals = [], rows = [];
  const isExp = wpId === 'expedition_route';
  const wpAlvl = m.getWaypointByIdV42(wpId)?.levels.hell ?? 84;
  const expCtx = { sourceKind: 'expedition', tormentTier: 0, miDropMult: 1, wsBonusMult: 1 };
  const wpTrashCtx = isExp ? null : { ...m.buildWaypointLootContextBaseV42({ waypointId: wpId, difficulty: 'hell', effectiveAreaLevel: wpAlvl, isFinalWave: false, tormentTier: 0, miDropMult: 1, wsBonusMult: 1 }), tormentTier: 0 };
  const wpBossCtx = isExp ? null : { ...m.buildWaypointLootContextBaseV42({ waypointId: wpId, difficulty: 'hell', effectiveAreaLevel: wpAlvl, isFinalWave: true, tormentTier: 0, miDropMult: 1, wsBonusMult: 1 }), tormentTier: 0 };
  for (const seed of seeds) {
    const st = createLootSimState(m, seed, preIds);
    for (let w = 1; w <= wavesCount; w++) {
      const waveNum = ((w - 1) % 5) + 1;
      const isBoss = isExp ? w % 3 === 0 : waveNum === 5;
      const alvl = isExp ? 68 + (w % 15) + (w % 15 >= 12 ? 3 : 0) : wpAlvl;
      const ctx = isExp ? expCtx : (isBoss ? wpBossCtx : wpTrashCtx);
      stepSingleLootWave(m, st, { diff: 'hell', alvl, isBoss, mf, heroClassId, masteryId, ctx });
    }
    const g = summarizeGrailCounts(catMap, st.grail.discoveredCatalogIds, preIds.length);
    addedTotals.push(g.added);
    rows.push({ g, st });
  }
  const avg = (fn) => +(rows.reduce((s, r) => s + fn(r), 0) / rows.length).toFixed(2);
  const hours = (wavesCount * waveSec) / 3600;
  return {
    model: 'H', wpId, masteryId, mf, waves: wavesCount, preDiscovered: preIds.length, n: seeds.length,
    uniqueAvg: avg((r) => r.g.u), setAvg: avg((r) => r.g.s), miAvg: avg((r) => r.g.mi),
    addedAvg: avg((r) => r.g.added), completionPctAvg: avg((r) => +((r.g.added / 187) * 100).toFixed(4)),
    p10: nearestRankQuantile(addedTotals, 0.1), p50: nearestRankQuantile(addedTotals, 0.5), p90: nearestRankQuantile(addedTotals, 0.9),
    equipPer1kW: avg((r) => (r.st.equipRolls * 1000) / wavesCount),
    dustPer1kW: avg((r) => (r.st.dust * 1000) / wavesCount),
    dustPerHour: Math.round(avg((r) => r.st.dust / hours)),
    dupRatePct: avg((r) => (r.st.totalCatalogDrops > 0 ? (r.st.duplicateCatalogDrops / r.st.totalCatalogDrops) * 100 : 0)),
    mainMiDropsAvg: avg((r) => r.st.mainPoolMiDrops), targetedMiDropsAvg: avg((r) => r.st.targetedMiDrops),
    pityHitsAvg: avg((r) => r.st.pityHits),
  };
}

const CAMPAIGN_PROFILES_V491 = Object.freeze({
  direct_push: [
    { diff: 'normal', expWaves: 30, wpWaves: 120, alvlLo: 4, alvlHi: 34, mf: 10, wps: ['wp_a1_crypt', 'wp_a3_travincal'] },
    { diff: 'nightmare', expWaves: 30, wpWaves: 320, alvlLo: 36, alvlHi: 59, mf: 35, wps: ['wp_a2_arcane', 'wp_a3_mephisto'] },
    { diff: 'hell', expWaves: 30, wpWaves: 900, alvlLo: 64, alvlHi: 85, mf: 70, wps: ['wp_a1_pit', 'wp_a3_travincal', 'wp_a3_mephisto'] },
  ],
  blocked_gear_up: [
    { diff: 'normal', expWaves: 36, wpWaves: 420, alvlLo: 4, alvlHi: 34, mf: 15, wps: ['wp_a1_andariel', 'wp_a3_mephisto', 'wp_a5_baal'] },
    { diff: 'nightmare', expWaves: 42, wpWaves: 960, alvlLo: 36, alvlHi: 59, mf: 45, wps: ['wp_a1_countess', 'wp_a3_travincal', 'wp_a3_mephisto', 'wp_a5_baal'] },
    { diff: 'hell', expWaves: 54, wpWaves: 2400, alvlLo: 64, alvlHi: 85, mf: 85, wps: ['wp_a1_pit', 'wp_a3_travincal', 'wp_a3_mephisto', 'wp_a4_river'] },
  ],
  waypoint_grind: [
    { diff: 'normal', expWaves: 36, wpWaves: 700, alvlLo: 4, alvlHi: 34, mf: 20, wps: ['wp_a1_andariel', 'wp_a3_mephisto', 'wp_a5_baal'] },
    { diff: 'nightmare', expWaves: 45, wpWaves: 1500, alvlLo: 36, alvlHi: 59, mf: 55, wps: ['wp_a3_travincal', 'wp_a3_mephisto', 'wp_a4_diablo', 'wp_a5_baal'] },
    { diff: 'hell', expWaves: 60, wpWaves: 3800, alvlLo: 64, alvlHi: 85, mf: 95, wps: ['wp_a1_pit', 'wp_a3_travincal', 'wp_a3_mephisto', 'wp_a4_diablo', 'wp_a5_baal'] },
  ],
});

function runCampaignOneSeed(m, seed, masteryId, profileKey) {
  const heroClassId = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find((p) => p.masteryId === masteryId).classId;
  const st = createLootSimState(m, seed, []);
  const stages = CAMPAIGN_PROFILES_V491[profileKey];
  const snaps = {};
  for (const seg of stages) {
    const totalW = seg.expWaves + seg.wpWaves;
    for (let i = 1; i <= totalW; i++) {
      const ratio = i / totalW;
      const alvl = Math.round(seg.alvlLo + (seg.alvlHi - seg.alvlLo) * ratio);
      const isFinalD15 = i === totalW;
      const inExp = isFinalD15 || i <= seg.expWaves;
      const wpId = seg.wps[Math.floor(ratio * seg.wps.length) % seg.wps.length];
      const waveNum = ((i - 1) % 5) + 1;
      const isBoss = isFinalD15 || (inExp ? i % 6 === 0 : waveNum === 5);
      const ctx = inExp
        ? { sourceKind: 'expedition', ...(seg.diff === 'hell' ? { tormentTier: 0 } : {}), miDropMult: 1, wsBonusMult: 1 }
        : { ...m.buildWaypointLootContextBaseV42({
            waypointId: wpId, difficulty: seg.diff, effectiveAreaLevel: alvl,
            isFinalWave: waveNum === 5, tormentTier: 0, miDropMult: 1, wsBonusMult: 1,
          }), ...(seg.diff === 'hell' ? { tormentTier: 0 } : {}) };
      stepSingleLootWave(m, st, { diff: seg.diff, alvl, isBoss, mf: seg.mf, heroClassId, masteryId, ctx });
    }
    snaps[seg.diff] = { count: st.grail.discoveredCatalogIds.length, waves: st.waves };
  }
  return { st, snaps, heroClassId, masteryId };
}

export function runModelFAndL100V491(m, opts = {}) {
  const masteryId = opts.masteryId ?? '2A';
  const seeds = opts.seeds ?? lootCampaignSeedsV491(30, opts.holdout);
  const catMap = new Map(m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.map((c) => [c.catalogId, c]));
  const fSummary = {};
  let blockedStates = [];
  for (const profileKey of Object.keys(CAMPAIGN_PROFILES_V491)) {
    const runs = seeds.map((s) => runCampaignOneSeed(m, s, masteryId, profileKey));
    if (profileKey === 'blocked_gear_up') blockedStates = runs;
    const norm = runs.map((r) => r.snaps.normal.count);
    const nm = runs.map((r) => r.snaps.nightmare.count);
    const hell = runs.map((r) => r.snaps.hell.count);
    fSummary[profileKey] = {
      wavesTotal: runs[0].snaps.hell.waves,
      normalP50: nearestRankQuantile(norm, 0.5),
      nightmareP50: nearestRankQuantile(nm, 0.5),
      hellP50: nearestRankQuantile(hell, 0.5),
      hellP90: nearestRankQuantile(hell, 0.9),
      hellPctP50: +((nearestRankQuantile(hell, 0.5) / 187) * 100).toFixed(2),
      ge38Ratio: +(hell.filter((x) => x >= 38).length / hell.length).toFixed(3),
      ge40Ratio: +(hell.filter((x) => x >= 40).length / hell.length).toFixed(3),
    };
  }
  if (opts.skipL100) return { modelF: fSummary, modelL100: {} };
  const allWps = m.WAYPOINT_HUNT_ZONES_V42.map((w) => w.waypointId);
  const wpCache = new Map(allWps.map((id) => {
    const alvl = Math.max(82, m.getWaypointByIdV42(id)?.levels.hell ?? 85);
    return [id, {
      alvl,
      trash: { ...m.buildWaypointLootContextBaseV42({ waypointId: id, difficulty: 'hell', effectiveAreaLevel: alvl, isFinalWave: false, tormentTier: 0, miDropMult: 1, wsBonusMult: 1 }), tormentTier: 0 },
      boss: { ...m.buildWaypointLootContextBaseV42({ waypointId: id, difficulty: 'hell', effectiveAreaLevel: alvl, isFinalWave: true, tormentTier: 0, miDropMult: 1, wsBonusMult: 1 }), tormentTier: 0 },
    }];
  }));
  const l100Strategies = opts.l100Strategies ?? ['rotating_all_waypoints', 'fixed_mephisto', 'batched_offline_mephisto'];
  const l100Summary = {};
  for (const strat of l100Strategies) {
    const endCounts = [], curve25 = [], curve50 = [], curve75 = [];
    for (const baseRun of blockedStates) {
      const st = {
        ...baseRun.st,
        grail: { ...baseRun.st.grail, discoveredCatalogIds: [...baseRun.st.grail.discoveredCatalogIds] },
        seenIds: new Set(baseRun.st.seenIds),
      };
      let elapsedSec = 0, w = 0;
      while (elapsedSec < 100 * 3600) {
        w += 1;
        const hrs = elapsedSec / 3600;
        const mf = hrs < 25 ? 110 : hrs < 50 ? 145 : 175;
        const waveSec = hrs < 25 ? 3.1 : hrs < 50 ? 2.85 : 2.7;
        const wpId = strat === 'rotating_all_waypoints' ? allWps[Math.floor((w - 1) / 25) % allWps.length] : 'wp_a3_mephisto';
        const isBoss = ((w - 1) % 5) + 1 === 5;
        const wpEntry = wpCache.get(wpId);
        stepSingleLootWave(m, st, { diff: 'hell', alvl: wpEntry.alvl, isBoss, mf, heroClassId: baseRun.heroClassId, masteryId, ctx: isBoss ? wpEntry.boss : wpEntry.trash });
        elapsedSec += waveSec + (strat !== 'batched_offline_mephisto' && w % 45 === 0 ? 4.5 : 0);
        if (curve25.length < endCounts.length + 1 && elapsedSec >= 25 * 3600) curve25.push(st.grail.discoveredCatalogIds.length);
        if (curve50.length < endCounts.length + 1 && elapsedSec >= 50 * 3600) curve50.push(st.grail.discoveredCatalogIds.length);
        if (curve75.length < endCounts.length + 1 && elapsedSec >= 75 * 3600) curve75.push(st.grail.discoveredCatalogIds.length);
      }
      const sum = summarizeGrailCounts(catMap, st.grail.discoveredCatalogIds, 0);
      endCounts.push(sum.total);
    }
    const p50 = nearestRankQuantile(endCounts, 0.5);
    l100Summary[strat] = {
      masteryId, n: seeds.length, p10: nearestRankQuantile(endCounts, 0.1), p50, p90: nearestRankQuantile(endCounts, 0.9),
      p50Pct: +((p50 / 187) * 100).toFixed(2),
      inTarget80To85Ratio: +(endCounts.filter((c) => c >= 150 && c <= 158).length / endCounts.length).toFixed(3),
      curveP50: [fSummary.blocked_gear_up.hellP50, nearestRankQuantile(curve25, 0.5), nearestRankQuantile(curve50, 0.5), nearestRankQuantile(curve75, 0.5), p50],
    };
  }
  return { modelF: fSummary, modelL100: l100Summary };
}

export function runModelTSetHoursV491(m, seedsPerMastery = 10, maxHours = 72, paceMap = null, mRange = null) {
  const catalog = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const masteries = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;
  const riverCtx = {
    normal: [false, true].map((fin) => m.buildWaypointLootContextBaseV42({ waypointId: 'wp_a4_river', difficulty: 'normal', effectiveAreaLevel: 34, isFinalWave: fin, tormentTier: 0, miDropMult: 1, wsBonusMult: 1 })),
    nightmare: [false, true].map((fin) => m.buildWaypointLootContextBaseV42({ waypointId: 'wp_a4_river', difficulty: 'nightmare', effectiveAreaLevel: 56, isFinalWave: fin, tormentTier: 0, miDropMult: 1, wsBonusMult: 1 })),
    hell: [false, true].map((fin) => ({ ...m.buildWaypointLootContextBaseV42({ waypointId: 'wp_a4_river', difficulty: 'hell', effectiveAreaLevel: 85, isFinalWave: fin, tormentTier: 0, miDropMult: 1, wsBonusMult: 1 }), tormentTier: 0 })),
    torment: [false, true].map((fin) => m.buildWaypointLootContextBaseV42({ waypointId: 'wp_a4_river', difficulty: 'hell', effectiveAreaLevel: 95, isFinalWave: fin, tormentTier: 2, miDropMult: 1.5, wsBonusMult: 1.5 })),
  };
  const allS3 = [];
  const byMastery = {};
  const lo = mRange ? mRange[0] : 0, hi = mRange ? Math.min(masteries.length, mRange[1]) : masteries.length;
  for (let mIdx = lo; mIdx < hi; mIdx++) {
    const mid = masteries[mIdx].masteryId;
    const heroClassId = masteries[mIdx].classId;
    const ownSetIds = new Set(catalog.filter((c) => c.rarity === 'set' && c.targetMasteries.includes(mid)).map((c) => c.catalogId));
    const routes = paceMap ? [`${mid}-L`, `${mid}-R`] : [mid];
    for (const routeKey of routes) {
      const customPace = paceMap?.[routeKey];
      const s3Hours = [];
      for (let s = 0; s < seedsPerMastery; s++) {
        const st = createLootSimState(m, 910000 + mIdx * 100 + s, []);
        const got = new Set();
        let sec = 0, doneH = null, w = 0;
        while (sec < maxHours * 3600) {
          w += 1;
          const h = sec / 3600;
          const stage = h < 4
            ? { diff: 'normal', alvl: Math.min(34, 12 + Math.floor(h * 6)), waveSec: 4.0, mf: 15 }
            : h < 12
              ? { diff: 'nightmare', alvl: Math.min(56, 40 + Math.floor((h - 4) * 2.5)), waveSec: 3.2, mf: 45 }
              : h < 48
                ? { diff: 'hell', alvl: Math.min(85, 70 + Math.floor((h - 12) * 0.6)), waveSec: 2.8, mf: 95 }
                : { diff: 'torment', alvl: 95, waveSec: 2.6, mf: 140 };
          const isBoss = ((w - 1) % 5) + 1 === 5;
          const ctx = riverCtx[stage.diff][isBoss ? 1 : 0];
          stepSingleLootWave(m, st, { diff: stage.diff, alvl: stage.alvl, isBoss, mf: stage.mf, heroClassId, masteryId: mid, ctx });
          for (const id of st.grail.discoveredCatalogIds) if (ownSetIds.has(id)) got.add(id);
          sec += customPace?.[stage.diff] ?? stage.waveSec;
          if (got.size >= 3 && doneH === null) { doneH = +(sec / 3600).toFixed(2); break; }
        }
        s3Hours.push(doneH);
        allS3.push(doneH);
      }
    byMastery[routeKey] = {
      p50: nearestRankQuantile(s3Hours, 0.5), p90: nearestRankQuantile(s3Hours, 0.9),
      done24h: s3Hours.filter((x) => x !== null && x <= 24).length,
      done48h: s3Hours.filter((x) => x !== null && x <= 48).length,
      done72h: s3Hours.filter((x) => x !== null && x <= 72).length,
    };
    }
  }
  return {
    model: 'T', seedsPerMastery, maxHours,
    overallP50: nearestRankQuantile(allS3, 0.5), overallP90: nearestRankQuantile(allS3, 0.9),
    focus: { '4B': byMastery['4B'] ?? byMastery['4B-L'], '4C': byMastery['4C'] ?? byMastery['4C-L'], '6B': byMastery['6B'] ?? byMastery['6B-L'], '7B': byMastery['7B'] ?? byMastery['7B-L'] },
    byMastery,
  };
}

async function main() {
  const preset = process.argv.find((a) => a.startsWith('--preset='))?.split('=')[1] ?? 'm00_baseline';
  const only = process.argv.find((a) => a.startsWith('--only='))?.split('=')[1] ?? 'all';
  const seedsN = Number(process.argv.find((a) => a.startsWith('--seeds='))?.split('=')[1] ?? '30');
  const out = process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] ?? '';
  const holdout = process.argv.includes('--holdout');
  const commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  const baseM = await loadLootBundleV491(preset === 'legacy_490' ? { legacy490: true } : {});
  const reachability = auditCatalogReachabilityV491(baseM);
  const report = { commit, node: process.version, preset, only, holdout, reachability };

  if ((preset === 'm00_baseline' || preset === 'h_ablation') && (only === 'all' || only === 'h4')) {
    report.mephistoFourGroups = {};
    for (const [k, patch] of Object.entries(LOOT_PRESET_PATCHES_V491)) {
      const mod = Object.keys(patch).length === 0 ? baseM : await loadLootBundleV491(patch);
      report.mephistoFourGroups[k] = runModelHFixedZoneV491(mod, { wpId: 'wp_a3_mephisto', waves: 10000, seeds: lootFixedSeedsV491(seedsN, holdout) });
    }
  }
  if ((preset === 'm00_baseline' || preset === 'v491_prod' || preset === 'legacy_490') && (only === 'all' || only === 'hextra')) {
    report.modelHExtra = {
      meph10k: runModelHFixedZoneV491(baseM, { wpId: 'wp_a3_mephisto', waves: 10000, seeds: lootFixedSeedsV491(seedsN, holdout) }),
      baal10k: runModelHFixedZoneV491(baseM, { wpId: 'wp_a5_baal', waves: 10000, seeds: lootFixedSeedsV491(seedsN, holdout) }),
      travincal10k: runModelHFixedZoneV491(baseM, { wpId: 'wp_a3_travincal', waves: 10000, seeds: lootFixedSeedsV491(seedsN, holdout) }),
      expedition10k: runModelHFixedZoneV491(baseM, { wpId: 'expedition_route', waves: 10000, seeds: lootFixedSeedsV491(seedsN, holdout) }),
      meph25k: runModelHFixedZoneV491(baseM, { wpId: 'wp_a3_mephisto', waves: 25000, seeds: lootFixedSeedsV491(seedsN, holdout) }),
      mephPartial30: runModelHFixedZoneV491(baseM, { wpId: 'wp_a3_mephisto', waves: 10000, preDiscoveredCount: 30, seeds: lootFixedSeedsV491(seedsN, holdout) }),
    };
  }
  if ((preset === 'm00_baseline' || preset === 'v491_prod' || preset === 'legacy_490') && (only === 'all' || only === 'fl100')) {
    Object.assign(report, runModelFAndL100V491(baseM, { seeds: lootCampaignSeedsV491(seedsN, holdout) }));
  }
  if ((preset === 'm00_baseline' || preset === 'v491_prod' || preset === 'legacy_490') && (only === 'all' || only === 't')) {
    report.modelT = runModelTSetHoursV491(baseM, 10, 72);
  }
  const text = JSON.stringify(report, null, 2);
  console.log(text);
  if (out) writeFileSync(out, text + '\n', 'utf8');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
