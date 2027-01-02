#!/usr/bin/env node
/**
 * PerpetualDusk v4.9.1 · M02 & M03 Gate: Mercenary 75f Throttling, Clock Rebuild & 3/4/5 Wave Supply
 */
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

function loadBundle() {
  const tmp = mkdtempSync(join(tmpdir(), 'pd-v49-m023-'));
  try {
    const outfile = join(tmp, 'm023.cjs');
    writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
    buildSync({
      platform: 'node', bundle: true, outfile,
      alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
      stdin: {
        resolveDir: process.cwd(),
        contents: `
          export * from './src/core-sim/index';
          export * from './src/core-sim/v4/hostSession/beltPersistenceV491';
          export * from './src/core-sim/v4/hostSession/shellBeltPotionsV4';
          export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
          export * from './src/core-sim/v4/hostSession/v4LiveSession';
        `,
      },
    });
    return createRequire(import.meta.url)(outfile);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const api = loadBundle();

function makeCombat(belt = { heal: 4, mana: 4, rejuv: 4 }) {
  return {
    tick: 100,
    hero: { hp: 40, maxHp: 100, mana: 30, maxMana: 100, mp: 30, maxMp: 100 },
    merc: { hp: 30, maxHp: 100, reviveTicks: 0 },
    belt: { ...belt },
    enemies: [],
  };
}

function testMercThrottlingAndClockRebuild() {
  assert.equal(api.MERC_AUTO_HEAL_COOLDOWN_FRAMES_V491, 75);

  // 1. Neither automatic heal->rejuv fallback nor automatic rejuv->heal fallback can bypass ban
  const cBan = makeCombat({ heal: 0, mana: 4, rejuv: 4 });
  assert.deepEqual(api.useBeltPotionV4(cBan, 'merc', 'heal', true), { ok: false, reason: 'empty' });
  assert.deepEqual(api.useBeltPotionV4(cBan, 'merc', 'rejuv', true), { ok: false, reason: 'empty' });
  cBan.belt.heal = 4;
  assert.deepEqual(api.useBeltPotionV4(cBan, 'merc', 'rejuv', true), { ok: false, reason: 'empty' });
  assert.deepEqual(cBan.belt, { heal: 4, mana: 4, rejuv: 4 });

  // Full merc returns 'full' even on automatic rejuv check; missing/dead merc returns invalid_target / dead
  cBan.merc.hp = 100;
  assert.deepEqual(api.useBeltPotionV4(cBan, 'merc', 'rejuv', true), { ok: false, reason: 'full' });
  cBan.merc.hp = 0;
  assert.deepEqual(api.useBeltPotionV4(cBan, 'merc', 'heal', true), { ok: false, reason: 'dead' });
  delete cBan.merc;
  assert.deepEqual(api.useBeltPotionV4(cBan, 'merc', 'heal', true), { ok: false, reason: 'invalid_target' });

  // 2. heal=1 is reserved for hero on auto merc, while manual merc feeding can still use heal=1 and rejuv
  const cRes = makeCombat({ heal: 1, mana: 0, rejuv: 1 });
  assert.deepEqual(api.useBeltPotionV4(cRes, 'merc', 'heal', true), { ok: false, reason: 'empty' });
  assert.equal(cRes.belt.heal, 1);
  assert.deepEqual(api.useBeltPotionV4(cRes, 'merc', 'rejuv', false), { ok: true, kind: 'rejuv' });
  cRes.tick += 1;
  cRes.merc.hp = 30;
  assert.deepEqual(api.useBeltPotionV4(cRes, 'merc', 'heal', false), { ok: true, kind: 'heal' });
  assert.deepEqual(cRes.belt, { heal: 0, mana: 0, rejuv: 0 });

  // 3. 75-frame cooldown across waves + battle clock rebuild rebasing + camp muster reset
  const cCd = makeCombat({ heal: 4, mana: 4, rejuv: 4 });
  cCd.tick = 500;
  assert.deepEqual(api.useBeltPotionV4(cCd, 'merc', 'heal', true), { ok: true, kind: 'heal' });
  assert.equal(cCd.belt.heal, 3);
  cCd.merc.hp = 30;
  cCd.tick = 520; // 20 frames elapsed => 55 frames remaining
  assert.deepEqual(api.useBeltPotionV4(cCd, 'merc', 'heal', true), { ok: false, reason: 'cooldown' });

  // Battle clock rebuilt to tick=0 without camp muster: must still wait remaining 55 frames (ready at tick 55)
  cCd.tick = 0;
  assert.deepEqual(api.useBeltPotionV4(cCd, 'merc', 'heal', true), { ok: false, reason: 'cooldown' });
  cCd.tick = 54;
  assert.deepEqual(api.useBeltPotionV4(cCd, 'merc', 'heal', true), { ok: false, reason: 'cooldown' });
  cCd.tick = 55;
  assert.deepEqual(api.useBeltPotionV4(cCd, 'merc', 'heal', true), { ok: true, kind: 'heal' });
  assert.equal(cCd.belt.heal, 2);

  // Camp muster immediately clears merc auto-heal cooldown
  cCd.merc.hp = 30;
  cCd.tick = 60;
  assert.deepEqual(api.useBeltPotionV4(cCd, 'merc', 'heal', true), { ok: false, reason: 'cooldown' });
  api.musterSlotBeltAtCampV491({ difficulty: 'hell' }, cCd, true);
  assert.deepEqual(api.useBeltPotionV4(cCd, 'merc', 'heal', true), { ok: true, kind: 'heal' });
}

function testIntervalSupplyOverflowAndDifficultyConversion() {
  // Full belt passing supply point does not bank/defer overflow when drinking 1 bottle right after
  const slot = {
    difficulty: 'normal',
    beltState: { heal: 4, mana: 4, rejuv: 4 },
    beltSupplyWaveProgress: { remainder: 2, interval: 3 },
  };
  const wNorm = { isBossWave: false, killedEliteCount: 0, difficulty: 'normal', tormentTier: 0 };
  api.applyClearedWavesToSlotBeltV491(slot, [wNorm], 1);
  assert.deepEqual(slot.beltState, { heal: 4, mana: 4, rejuv: 4 });
  assert.deepEqual(slot.beltSupplyWaveProgress, { remainder: 0, interval: 3 });
  slot.beltState.heal = 3;
  api.applyClearedWavesToSlotBeltV491(slot, [wNorm], 1);
  assert.deepEqual(slot.beltState, { heal: 3, mana: 4, rejuv: 4 }, 'Overflow at supply point must not defer to next wave');
  assert.deepEqual(slot.beltSupplyWaveProgress, { remainder: 1, interval: 3 });

  // Difficulty remainder conversion floor(p * newN / oldN) without granting potions
  slot.beltSupplyWaveProgress = { remainder: 2, interval: 3 };
  api.convertSlotBeltDifficultyRemainderV491(slot, 'normal', 'hell');
  assert.deepEqual(slot.beltSupplyWaveProgress, { remainder: 3, interval: 5 }); // floor(2*5/3) = 3
  api.convertSlotBeltDifficultyRemainderV491(slot, 'hell', 'nightmare');
  assert.deepEqual(slot.beltSupplyWaveProgress, { remainder: 2, interval: 4 }); // floor(3*4/5) = 2
  api.convertSlotBeltDifficultyRemainderV491(slot, 'nightmare', 'normal');
  assert.deepEqual(slot.beltSupplyWaveProgress, { remainder: 1, interval: 3 }); // floor(2*3/4) = 1
  assert.deepEqual(slot.beltState, { heal: 3, mana: 4, rejuv: 4 }, 'Difficulty conversion never grants potions');
}

testMercThrottlingAndClockRebuild();
testIntervalSupplyOverflowAndDifficultyConversion();
console.log('[PASS] test_v49_04_m02_m03_merc_and_supply');
