import assert from 'node:assert/strict';

export function testBeltSupplyAfterClearedWaves(api) {
  const belt = { heal: 0, mana: 0, rejuv: 0 };
  const normal = { killedEliteCount: 0, isBossWave: false };
  const elite = { ...normal, killedEliteCount: 2 };
  const boss = { ...elite, isBossWave: true };
  const wt0 = { ...elite, difficulty: 'hell', tormentTier: 0 };
  const empty = { heal: 0, mana: 0, rejuv: 0 };
  const trial = { ...empty };
  api.supplyClearedWavesV4(trial, [wt0]);
  assert.deepEqual(trial, { heal: 1, mana: 2, rejuv: 0 });
  api.supplyClearedWavesV4(trial, [{ ...wt0, isBossWave: true }, wt0], 3, 0);
  assert.deepEqual(trial, { heal: 4, mana: 4, rejuv: 4 });
  const offline = { ...empty };
  api.supplyClearedWavesV4(offline, [{ ...wt0, isBossWave: true }, wt0, wt0], 2, 0);
  assert.deepEqual(offline, { heal: 2, mana: 4, rejuv: 0 });
  for (const [difficulty, tormentTier] of [['normal', 0], ['nightmare', 0], ['hell', 1], ['hell', 2], ['hell', 3]]) {
    const stock = { ...empty };
    api.supplyClearedWavesV4(stock, [{ ...elite, difficulty, tormentTier }]);
    assert.deepEqual(stock, { heal: 2, mana: 2, rejuv: 1 });
  }
  api.supplyClearedWavesV4(belt, [normal]);
  assert.deepEqual(belt, { heal: 1, mana: 2, rejuv: 0 });
  api.supplyClearedWavesV4(belt, [elite]);
  assert.deepEqual(belt, { heal: 3, mana: 4, rejuv: 1 });
  api.supplyClearedWavesV4(belt, [boss, elite, normal], 2, 0);
  assert.deepEqual(belt, { heal: 4, mana: 4, rejuv: 2 });
  api.supplyClearedWavesV4(belt, [boss]);
  assert.deepEqual(belt, { heal: 4, mana: 4, rejuv: 4 });
  api.supplyClearedWavesV4(belt, []);
  assert.deepEqual(belt, { heal: 4, mana: 4, rejuv: 4 });
}
