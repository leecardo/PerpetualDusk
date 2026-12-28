#!/usr/bin/env node
/** V4.8 · M03 Gate 14: Holy Pulse remaining damage and Riposte per-tick ownership. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const dir = mkdtempSync(join(tmpdir(), 'pd-v48-14-'));
let m;
try {
  const outfile = join(dir, 'core.mjs');
  await build({
    stdin: { resolveDir: join(import.meta.dirname, '../../src/core-sim/v4'), contents: `
      export { createRngStreamsV4 } from './foundation/rng';
      export { createInitialBattleWorldV4 } from './runtime/battleWorld';
      export { stepFrameV4 } from './runtime/frameStepper';
      export { resolveGearDefenseEventV41, stepEnemyAilmentsV4 } from './runtime/frameAilmentAndDefenseV43';
      export { exportTriggerContributionWindowSnapshotV48 } from './runtime/triggerContributionWindowV48';
      export { cleanseOneWeakestHeroAilmentV48 } from './runtime/triggerEffectsV48';
      export { stepEnemyCounterAndPotionsV4 } from './hostSession/shellLiveDefenseAndPotionsV4';
      export * from './hostSession/enemyAffixAndCurseRuntimeV42';` },
    bundle: true, platform: 'node', format: 'esm', outfile,
  });
  m = await import(pathToFileURL(outfile));
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const HOLY = 'proc_holy_pulse';
const RIPOSTE = 'proc_parry_riposte';
const zero = [0, 0, 0, 0, 0, 0];
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
function world(effectId = HOLY) {
  const build = {
    level: 60, normalMilestonesCleared: 5, primaryClassId: 'c5_paladin', primaryMasteryId: '5B',
    primaryPoints: { P: 15, Q: 12, T: 6, U: 6 }, branchChoice: 'L',
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 80 }, activeSlotReplacements: [],
  };
  const enemy = { id: 'e', x: 3, y: 0, life: 5000, maxLife: 5000, resistances: zero, ailments: [], deathSettled: false };
  const w = m.createInitialBattleWorldV4({ build, rng: m.createRngStreamsV4(1), enemies: [enemy] });
  Object.assign(w.hero, { pos: { x: 1, y: 0 }, weaponMainPhys: 200, liveArmor: 0, life: 2000, maxLife: 2000,
    globalIncByElement: zero, sourcePenetration: zero, shield: 0 });
  w.triggers = [{ triggerId: `hero:eq:old:${effectId}`, effectId, ownerId: 'hero', sourceSlotOrder: 1,
    hook: effectId === HOLY ? 'on_block' : 'on_parry', allowedBases: ['W', 'S', 'B'], maxDepth: 1,
    personalIcdFrames: 15, independentManaCost: 0, baseChance: 1, damageScalar: 130, element: effectId === HOLY ? 'magic' : 'phys' }];
  return w;
}

function status(stackedModeV46, list, extra = {}) {
  const initial = m.createEnemyStatusRuntimeStateV42(0, { stackedModeV46 });
  const dots = list.map(([kind, rawTickDamage, remainingFrames = 1, nextTickInFrames = 1, mountSeq = 0], i) => ({
    kind, rawTickDamage, remainingFrames, nextTickInFrames, mountSeq: mountSeq || i + 1,
    sourceEnemyId: 'e', sourceName: 'e', attackerLevel: 1,
  }));
  return { ...initial, ...extra, curses: { ...initial.curses, ...extra.curses },
    dots: Object.fromEntries(dots.map(d => [d.kind, d])), ...(stackedModeV46 && { dotStacksV46: dots }) };
}

for (const stacked of [false, true]) {
  for (const [label, list, extra, alive, expected] of [
    ['amplify', [['bleed', 9], ['poison', 10], ['burn', 11]], { curses: { amplify: 20 } }, [], 'poison'],
    ['ward', [['bleed', 9], ['poison', 10]], { arcaneWardTicks: 20 }, [], 'poison'],
    ['lower resist', [['burn', 9], ['bleed', 10]], { curses: { lower_resist: 20 } }, [], 'bleed'],
    ['conviction', [['burn', 9], ['bleed', 10]], {}, [{ id: 'a', hp: 100, atkDmg: 0, convictionStrip: 25 }], 'bleed'],
  ]) {
    const w = world();
    const state = status(stacked, list, extra);
    const defense = { uncappedResistances: zero, armor: 0, dotMitigationPct: 0.15 };
    const stepped = m.stepEnemyStatusFrameV42({ state, heroHp: 2000, heroMaxHp: 2000, heroDefense: defense, aliveEnemies: alive });
    assert.equal([...stepped.dotTicks].sort((a, b) => a.mitigatedDamage - b.mitigatedDamage)[0].kind, expected);
    w.hero.enemyStatusV46 = state;
    w.hero.enemyStatusDefenseV48 = { defense, mods: stepped.modifiersUsedForDots };
    m.resolveGearDefenseEventV41(w, w.enemies[0], 'on_block');
    const after = w.hero.enemyStatusV46;
    assert.equal(after.dots[expected], undefined, `${label}, stacked=${stacked}`);
    assert.equal(Object.keys(after.dots).length, list.length - 1);
    assert.deepEqual(after.curses, state.curses);
    assert.equal(after.arcaneWardTicks, state.arcaneWardTicks);
    if (label === 'amplify') {
      m.cleanseOneWeakestHeroAilmentV48(w);
      assert.deepEqual(Object.keys(w.hero.enemyStatusV46.dots), ['bleed']);
    }
  }
  const w = world();
  const cleanse = list => {
    w.hero.enemyStatusV46 = status(stacked, list);
    return m.cleanseOneWeakestHeroAilmentV48(w)?.split(':')[0];
  };
  assert.equal(cleanse([['burn', 100, 3, 4], ['poison', 2]]), 'burn', 'still active but no remaining tick');
  assert.equal(cleanse([['burn', 1, 0], ['poison', 4]]), 'poison', 'expired dots are ineligible');
  const interval = stacked ? m.DOT_SPECS_V46.burn.intervalFrames : m.STATUS_CONSTANTS_V42.dotTickIntervalFrames;
  assert.equal(cleanse([['burn', 6, interval + 1, 1], ['poison', 10, interval + 1, interval]]), 'poison');
  assert.equal(cleanse([['poison', 10, 1, 1, 2], ['burn', 10, 1, 1, 10]]), stacked ? 'poison' : 'burn');
  w.hero.liveArmor = 5000;
  assert.equal(cleanse([['bleed', 11], ['burn', 10]]), stacked ? 'burn' : 'bleed');
  w.hero.liveArmor = 0;
  w.activeAction = { actorId: 'hero' };
  assert.equal(cleanse([['bleed', 9], ['burn', 10]]), stacked ? 'burn' : 'bleed');
  w.hero.shield = 10;
  assert.equal(cleanse([['bleed', 9], ['burn', 10]]), 'bleed');
  if (stacked) {
    assert.equal(cleanse([['poison', 15], ['poison', 12], ['burn', 8]]), 'poison', 'secondary stack scaled by 0.55');
    assert.deepEqual(w.hero.enemyStatusV46.dotStacksV46.map(d => d.mountSeq), [1, 3]);
    assert.equal(w.hero.enemyStatusV46.dots.poison.rawTickDamage, 15);
  }
}

// Use the host's current defense, not stale world state; the next graze must not restore the cleansed dot.
for (const stacked of [false, true]) {
  const w = world();
  w.hero.shieldBlockChance = 0.75;
  const c = { tick: 1, hero: { hp: 2000, maxHp: 2000, mana: 200, maxMana: 200 }, merc: { hp: 0 },
    enemies: [{ id: 'e', hp: 5000, maxHp: 5000, atkDmg: 1, totalF: 1, lvl: 1, convictionStrip: 25 }],
    recentDmgWindow: [], belt: { heal: 1 }, enemyStatusV42: status(stacked, [['burn', 9, 2, 2], ['bleed', 10, 2, 2]]) };
  m.stepEnemyCounterAndPotionsV4(c, {}, { difficulty: stacked ? 'hell' : 'normal' },
    { v41_dodge_pct: 0, est_evade_pct: 0, v41Res: zero }, {}, c.enemies, w);
  assert.equal(c.defenseEvents[0]?.detail, 'on_block');
  assert.deepEqual(Object.keys(c.enemyStatusV42.dots), ['burn']);
}

const snapshot = w => m.exportTriggerContributionWindowSnapshotV48(w.triggerContribWindowV48, w.frame, w.triggers);
function riposte() {
  const w = world(RIPOSTE);
  w.hero.globalIncByElement = [1, 0, 0, 0, 0, 0];
  m.resolveGearDefenseEventV41(w, w.enemies[0], 'on_parry');
  near(snapshot(w).rows[0].postMitDamage, 481);
  const [bleed] = w.enemies[0].ailments;
  near(bleed.unamplifiedBasePerSec * 4, 240.5);
  assert.equal(bleed.remainingFrames, 100);
  assert.equal(bleed.triggerId, w.triggers[0].triggerId);
  assert.equal(bleed.effectId, RIPOSTE);
  return w;
}
{
  const w = riposte();
  const enemy = w.enemies[0];
  const [bleed] = enemy.ailments;
  w.triggers = [{ ...w.triggers[0], triggerId: `hero:eq:new:${RIPOSTE}` }];
  enemy.resistances = [25, 0, 0, 0, 0, 0];
  const effects = { hits: [], dotTicksV47: [] };
  const life = enemy.life;
  for (let f = 1; f <= 100; f++) {
    m.stepFrameV4(w, { shellEffects: effects, choose: () => null });
    assert.equal(effects.dotTicksV47.length, Math.floor(f / 5));
    const { rows, totalAllyPostMitDamage } = snapshot(w);
    const old = rows.find(r => r.triggerId === bleed.triggerId);
    assert.equal(old.actualExecuted, 1);
    near(old.postMitDamage, 481 + life - enemy.life);
    near(totalAllyPostMitDamage, life - enemy.life);
    near(rows.find(r => r.currentlyEquipped).postMitDamage, 0);
  }
  assert.equal(enemy.ailments.length, 0);
  assert.equal(effects.hits.length, 20);
  for (const tick of effects.dotTicksV47) {
    assert.equal(tick.sourceId, bleed.instanceId);
    assert.equal(tick.triggerId, bleed.triggerId);
    assert.equal(tick.effectId, RIPOSTE);
    near(tick.damage, 12.025 * 1.6 * 0.75);
  }
  w.frame = 750;
  near(snapshot(w).rows.find(r => !r.currentlyEquipped).postMitDamage, life - enemy.life);
}
{
  const w = riposte();
  const enemy = w.enemies[0];
  enemy.ailments.unshift({ instanceId: 'bleed_native', element: 'phys', remainingFrames: 5, unamplifiedBasePerSec: 10, dotMultiplier: 1 });
  enemy.life = 5;
  w.frame = 5;
  m.stepEnemyAilmentsV4(w);
  assert.equal(enemy.life, 0);
  near(snapshot(w).rows[0].postMitDamage, 481 + 5 - 3.2);
}
console.log('[V4.8 M03 Gate 14 GREEN] Holy Pulse legacy/stacked cleanse + Riposte per-tick contribution');
