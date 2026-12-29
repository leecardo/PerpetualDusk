// Continuous equipment rolls, not kills or hours. Keep pity, grail and RNG between areas.
import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const { api: m, cleanup } = loadCoreSimBundleV43();
try {
  const runs = Number(process.argv[2] ?? 1);
  assert.ok(Number.isSafeInteger(runs) && runs > 0);
  const stages = [['normal', 34, 300], ['nightmare', 57, 700], ['hell', 85, 5000], ['torment', 99, 4000]];
  const sets = m.ALL_144_ENDGAME_CATALOG_ITEMS_V41.filter(x => x.rarity === 'set');
  const totals = stages.map(() => ({ sets: 0, repeats: 0, full: 0 }));
  const finishes = [];
  const routes = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;
  for (const pm of routes) {
    const native = new Set(sets.filter(x => x.targetMasteries.includes(pm.masteryId)).map(x => x.catalogId));
    assert.equal(native.size, 3);
    const times = [];
    for (let run = 0; run < runs; run++) {
      let rngStreams = m.createRngStreamsV4(48001 + run);
      let lootProgress = { normalUniqueMissCount: 0, highRuneMissCount: 0 };
      let grail = { domain: 'normal', discoveredCatalogIds: [], discoveredNaturalT0Count: 0 };
      let seq = 0;
      const owned = new Set();
      for (const [index, [difficulty, areaLevel, rolls]] of stages.entries()) {
        const tally = totals[index];
        for (let i = 0; i < rolls; i++) {
          const drop = m.rollExpeditionLootV41({ rngStreams, difficulty, areaLevel, nextItemSequence: ++seq,
            lootProgress, grail, heroClassId: pm.classId, heroPrimaryMasteryId: pm.masteryId, magicFind: 50 });
          rngStreams = drop.nextRng;
          lootProgress = drop.nextLootProgress;
          grail = drop.nextGrail;
          if (drop.item.rarity !== 'set') continue;
          const id = drop.item.catalogRefId;
          tally.sets++;
          if (owned.has(id)) tally.repeats++;
          else {
            const piece = sets.find(x => x.catalogId === id);
            assert.ok(piece.minAreaLevel <= areaLevel && stages.findIndex(s => s[0] === piece.minDifficulty) <= index);
            assert.ok(grail.discoveredCatalogIds.includes(id));
            owned.add(id);
            if (native.has(id) && [...native].every(x => owned.has(x))) times.push(seq);
          }
        }
        if ([...native].every(x => owned.has(x))) tally.full++;
      }
    }
    console.log(pm.masteryId, 'first full set at equipment #', times.join(',') || 'not completed', `(${times.length}/${runs})`);
    finishes.push(...times);
  }
  const samples = runs * routes.length;
  finishes.sort((a, b) => a - b);
  console.table(stages.map(([difficulty, , rolls], i) => ({ difficulty, rolls, ...totals[i], samples })));
  console.log('median equipment # (including unfinished runs):', finishes[Math.ceil(samples / 2) - 1] ?? '>10000');
} finally { cleanup(); }
