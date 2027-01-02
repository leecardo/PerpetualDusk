import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const { api: m, cleanup } = loadCoreSimBundleV43();
try {
  const catalog = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41;
  const sets = catalog.filter(x => x.rarity === 'set');
  const routes = [...new Set(sets.flatMap(x => x.targetMasteries))];
  assert.equal(routes.length, 21);
  const grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
  const lootProgress = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
  const rolls = Array.from({ length: 3000 }, (_, i) => m.createRngStreamsV4(i + 48000));
  function sample(mastery, difficulty, areaLevel, seeds, discovered = []) {
    return seeds.map(rngStreams => m.rollExpeditionLootV41({
      rngStreams, difficulty, areaLevel, nextItemSequence: 1, lootProgress,
      grail: { ...grail, discoveredCatalogIds: discovered }, heroPrimaryMasteryId: mastery,
    }).item);
  }
  const bows = items => items.filter(i => ['bow', 'heavy_crossbow', 'hand_crossbow'].includes(m.getFormalBaseByIdV41(i.baseId).category)).length;
  const neutral = sample(undefined, 'normal', 34, rolls);
  const ranger = sample('7A', 'normal', 34, rolls);
  console.log('normal bows per 3000 equipment rolls', { neutral: bows(neutral), ranger: bows(ranger) });
  assert.deepEqual(ranger.map(i => i.rarity), neutral.map(i => i.rarity));
  assert.ok(bows(ranger) > bows(neutral) * 1.2);
  assert.equal(routes.length, 21);
  for (const id of routes) {
    const pieces = sets.filter(x => x.targetMasteries.includes(id));
    const late = ['1B','2B','3A','4B','4C','5C','6B','7B','8A','8C'].includes(id);
    assert.equal(pieces.length, 3);
    assert.equal(pieces.filter(p => p.minDifficulty === 'normal').length, id === '5B' ? 2 : 0);
    assert.equal(pieces.filter(p => p.minDifficulty !== 'hell' && p.minAreaLevel <= 55).length, late ? 1 : 2, id);
    assert.equal(pieces.filter(p => p.minDifficulty === 'hell' && p.minAreaLevel >= 60 && p.minAreaLevel <= 80).length, late ? 2 : 1, id);
    for (const p of pieces) assert.ok(p.minAreaLevel >= m.getFormalBaseByIdV41(p.baseId).reqLevel);
    const floor = { '2A':35, '1A':39, '2C':43, '6C':43, '5C':43, '4C':52 }[id];
    if (floor) assert.equal(Math.min(...pieces.map(p => p.minAreaLevel)), floor);
  }
  // Condition on the quality roll, not a tiny sample of lucky drops.
  const seeds = [];
  for (let i = 0; seeds.length < 300; i++) {
    const rng = m.createRngStreamsV4(i + 56000);
    if (m.drawFloat01V4(rng, 'lootAndForge').value < 0.0038) seeds.push(rng);
  }
  const shares = [];
  for (const route of routes) {
    const relevant = new Set(catalog.filter(x => x.rarity === 'unique' && x.targetMasteries.includes(route)).map(x => x.catalogId));
    const count = ids => sample(route, 'hell', 85, seeds, ids).filter(i => relevant.has(i.catalogRefId)).length;
    const fresh = count([]), complete = count([...relevant]);
    assert.ok(fresh >= 45 && fresh > complete, `${route}: ${fresh} vs ${complete}`);
    shares.push(fresh);
  }
  console.log('hell mastery matches per 300 unique rolls, all 21 routes', Math.min(...shares), Math.max(...shares));
  const setSeeds = [], bossSeeds = [];
  for (let i = 0; i < 120000; i++) {
    const rng = m.createRngStreamsV4(i + 56000);
    const q = m.drawFloat01V4(rng, 'lootAndForge').value;
    if (q >= 0.0038 && q < 0.008) setSeeds.push(rng);
    if (q < 0.002) bossSeeds.push(rng);
  }
  for (const [difficulty, level, count, pool] of [
    ['normal', 34, 2, bossSeeds], ['nightmare', 55, 32, setSeeds], ['hell', 85, 63, setSeeds],
  ]) {
    const expected = sets.filter(p => p.minAreaLevel <= level).map(p => p.catalogId);
    assert.equal(expected.length, count, difficulty);
    const actual = routes.flatMap(id => sample(id, difficulty, level, pool.slice(0, 80)).filter(i => i.rarity === 'set').map(i => i.catalogRefId));
    assert.deepEqual(new Set(actual), new Set(expected), difficulty);
  }
  const target = sets.find(x => x.targetMasteries.includes('6C')).catalogId;
  const seen = sets.filter(x => x.catalogId !== target).map(x => x.catalogId);
  const setDrops = sample('6C', 'hell', 85, setSeeds, seen);
  assert.ok(setDrops.every(x => x.rarity === 'set'));
  assert.ok(setDrops.filter(x => x.catalogRefId === target).length > setDrops.length * 0.2);
  const ordinary = sample(undefined, 'normal', 34, bossSeeds).filter(x => x.rarity === 'unique').length;
  const bosses = bossSeeds.filter(rngStreams => m.rollExpeditionLootV41({ rngStreams, difficulty: 'normal', areaLevel: 34,
    nextItemSequence: 1, lootProgress, grail, isBossEncounter: true, lootContextV42: { sourceKind: 'expedition' } }).item.rarity === 'unique').length;
  assert.ok(bosses > ordinary && bosses < ordinary * 1.3);
  // v4.9.1 M06: explicit Hell WT0 waypoint/expedition applies 0.0029/0.0034 while unscoped/Torment stay unchanged
  const bandRng = Array.from({ length: 40000 }, (_, i) => m.createRngStreamsV4(200000 + i))
    .find((r) => { const q = m.drawFloat01V4(r, 'lootAndForge').value; return q > 0.0030 && q < 0.0037; });
  assert.ok(bandRng);
  assert.equal(m.rollExpeditionLootV41({ rngStreams: bandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress, grail }).item.rarity, 'unique');
  assert.notEqual(m.rollExpeditionLootV41({ rngStreams: bandRng, difficulty: 'hell', areaLevel: 85, nextItemSequence: 1, lootProgress, grail, lootContextV42: { sourceKind: 'waypoint', tormentTier: 0 } }).item.rarity, 'unique');
  assert.equal(m.rollExpeditionLootV41({ rngStreams: bandRng, difficulty: 'torment', areaLevel: 85, nextItemSequence: 1, lootProgress, grail, lootContextV42: { sourceKind: 'waypoint', tormentTier: 1 } }).item.rarity, 'unique');
} finally { cleanup(); }
