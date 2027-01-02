import assert from 'node:assert/strict';

export function testBeltSupplyAfterClearedWaves(api) {
  // 1. Historical v4.8.9 formula snapshot preserved for regression parity
  const normal = { killedEliteCount: 0, isBossWave: false };
  const elite = { ...normal, killedEliteCount: 2 };
  const boss = { ...elite, isBossWave: true };
  const wt0 = { ...elite, difficulty: 'hell', tormentTier: 0 };
  const empty = { heal: 0, mana: 0, rejuv: 0 };
  const legacyTrial = { ...empty };
  api.legacySupplyClearedWavesV489(legacyTrial, [wt0]);
  assert.deepEqual(legacyTrial, { heal: 1, mana: 2, rejuv: 0 });
  api.legacySupplyClearedWavesV489(legacyTrial, [{ ...wt0, isBossWave: true }, wt0], 3, 0);
  assert.deepEqual(legacyTrial, { heal: 4, mana: 4, rejuv: 4 });
  for (const [difficulty, tormentTier] of [['normal', 0], ['nightmare', 0], ['hell', 1], ['hell', 2], ['hell', 3]]) {
    const stock = { ...empty };
    api.legacySupplyClearedWavesV489(stock, [{ ...elite, difficulty, tormentTier }]);
    assert.deepEqual(stock, { heal: 2, mana: 2, rejuv: 1 });
  }

  // 2. Active v4.9.1 rule: Normal 3 / Nightmare 4 / Hell WT0..3 5 waves => +1 heal +1 mana, no Boss/elite/rejuv bonus
  for (const [difficulty, tormentTier, interval] of [
    ['normal', 0, 3], ['nightmare', 0, 4], ['hell', 0, 5], ['hell', 1, 5], ['hell', 2, 5], ['hell', 3, 5],
  ]) {
    const b = { ...empty };
    const wave = { isBossWave: true, killedEliteCount: 3, difficulty, tormentTier };
    for (let w = 1; w < interval; w++) {
      api.supplyClearedWavesV4(b, [wave]);
      assert.deepEqual(b, { heal: 0, mana: 0, rejuv: 0 }, `${difficulty} WT${tormentTier} wave ${w} must not grant early`);
    }
    api.supplyClearedWavesV4(b, [wave]);
    assert.deepEqual(b, { heal: 1, mana: 1, rejuv: 0 }, `${difficulty} WT${tormentTier} wave ${interval} grants +1/+1/0`);
  }

  // 3. Section A1 worked example: N=4, stock 1/3/0, p=3 -> Boss -> 2/4/0, p=0; +9 waves -> 4/4/0, p=1 == 2+7 split
  const makeNmSlot = () => ({
    difficulty: 'nightmare',
    beltState: { heal: 1, mana: 3, rejuv: 0 },
    beltSupplyWaveProgress: { remainder: 3, interval: 4 },
  });
  const sWhole = makeNmSlot();
  const sSplit = makeNmSlot();
  const nmBoss = { isBossWave: true, killedEliteCount: 1, difficulty: 'nightmare', tormentTier: 0 };
  const nmTrash = { isBossWave: false, killedEliteCount: 2, difficulty: 'nightmare', tormentTier: 0 };
  api.applyClearedWavesToSlotBeltV491(sWhole, [nmBoss], 1);
  assert.deepEqual(sWhole.beltState, { heal: 2, mana: 4, rejuv: 0 });
  assert.deepEqual(sWhole.beltSupplyWaveProgress, { remainder: 0, interval: 4 });
  api.applyClearedWavesToSlotBeltV491(sWhole, [nmTrash], 9);
  assert.deepEqual(sWhole.beltState, { heal: 4, mana: 4, rejuv: 0 });
  assert.deepEqual(sWhole.beltSupplyWaveProgress, { remainder: 1, interval: 4 });

  api.applyClearedWavesToSlotBeltV491(sSplit, [nmBoss], 1);
  api.applyClearedWavesToSlotBeltV491(sSplit, [nmTrash], 2);
  api.applyClearedWavesToSlotBeltV491(sSplit, [nmTrash], 7);
  assert.deepEqual(sSplit, sWhole);
}
