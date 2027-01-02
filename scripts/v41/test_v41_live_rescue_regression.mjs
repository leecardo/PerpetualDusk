#!/usr/bin/env node
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import vm from 'node:vm';
import { measureRescue } from './live_rescue_endurance.mjs';
import { pairCombat, registerWaveCases } from './live_wave_regression.mjs';

const bundled = await build({
  stdin: { contents: `
    export * from './src/core-sim/index.ts';
    export { registerActiveV41StorageAdapterForHostV4 } from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
    export { waitForV41SettlementDrainV4 } from './src/core-sim/v4/hostSession/shellLeaseRuntimeHooksV4.ts';
    export { stepEnemyCounterAndPotionsV4 } from './src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts';
    export { bindShellLiveActionHostV4 } from './src/core-sim/v4/hostSession/shellLiveActionsV4.ts';
    export { stepLiveCombatTickV4, spawnZoneWaveV4 } from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts';
    export { V4LiveRuntimeSession } from './src/core-sim/v4/hostSession/v4LiveSession.ts';
    export { UI_KEY_TO_V4_CLASS_ID } from './src/core-sim/v4/hostSession/campfireProfilesV4.ts';
    export { getPrimaryDoctrineV2 } from './src/core-sim/v4/hostSession/shellMasteryProjectionV4.ts';
    export { V4_STATIC_REGISTRY_BUNDLE } from './src/core-sim/v4/masteries/registry.ts';
    export { HOTBAR_TO_V4_SLOT } from './src/core-sim/v4/hostSession/v41BridgeCombatProjectionV4.ts';
    export { spawnProjectileBatchV4 } from './src/core-sim/v4/runtime/projectiles.ts';
    export { stepMercRevivalV4 } from './src/core-sim/v4/hostSession/shellMercRescueV4.ts';
    export { applyEmptyLiveGameResetV4, loadActiveSlotIntoLiveStateV4 } from './src/core-sim/v4/hostSession/shellChronicleStateSyncV4.ts';
    export { V41LiveSession, createFreshPioneerSessionV41, FORMAL_CATALOG_V41 } from './src/core-sim/v4/itemization/index.ts';
  `, resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'cjs', target: 'es2022',
});
function fresh() {
  const module = { exports: {} };
  vm.runInNewContext(bundled.outputFiles[0].text, { module, exports: module.exports, console, performance, TextEncoder, TextDecoder, queueMicrotask, setTimeout, clearTimeout });
  const mod = module.exports;
  const c = mod.Game.combat = {
    rng: { ...mod.createRngStreamsV4(0x20261215), combatHitAndCrit: 0x20261215 },
    tick: 1, hero: { hp: 50, maxHp: 100, mana: 20, maxMana: 100 },
    merc: { hp: 25, maxHp: 100, reviveTicks: 0 },
    belt: { heal: 0, rejuv: 0, mana: 0 }, enemies: [], mercLeashCd: 150,
  };
  const world = { hero: { life: 50, maxLife: 100, mana: 20, maxMana: 100, reservedMana: 0 } };
  mod.bindShellLiveActionHostV4({}, () => ({ getLiveWorld: () => world }));
  mod.Game.gambits = [{ kind: 'merc_heal', enabled: true, threshold: 40 }];
  return { mod, c, world };
}
function counter(mod, c, heroSt = {}, mercSt = {}) {
  return mod.stepEnemyCounterAndPotionsV4(c, {}, { gambitPreset: 'balanced' }, heroSt, mercSt, c.enemies);
}
function enemies(c, damage, count) {
  c.enemies = Array.from({ length: count }, (_, i) => ({ id: `e${i}`, hp: 100, atkDmg: damage, totalF: 1, elapsed: 0 }));
}

const cases = [];
function test(name, fn) { cases.push([name, fn]); }
for (const [kind, heal, rejuv, expected] of [['rejuv', 0, 1, 90], ['rejuv', 1, 0, 70], ['heal', 1, 0, 70]]) {
  test(`M01 merc ${kind} red=${heal} purple=${rejuv}`, () => {
    const { mod, c, world } = fresh();
    Object.assign(c.belt, { heal, rejuv });
    assert.equal(mod.drinkBeltPotion('merc', kind), true);
    assert.equal(c.merc.hp, expected);
    assert.equal(c.hero.hp, 50, 'merc potion must not heal hero');
    assert.equal(c.hero.mana, 20, 'merc potion must not restore hero mana');
    assert.equal(world.hero.life, 50);
    assert.equal(c.belt.heal + c.belt.rejuv, 0);
  });
}
for (const state of ['empty', 'dead', 'full', 'missing', 'bad-target', 'bad-kind', 'merc-mana']) {
  test(`M01 reject ${state} without consuming`, () => {
    const { mod, c } = fresh();
    if (state !== 'empty') c.belt.heal = c.belt.rejuv = c.belt.mana = 1;
    if (state === 'dead') c.merc.hp = 0;
    if (state === 'full') c.merc.hp = 100;
    if (state === 'missing') delete c.merc;
    const before = JSON.stringify(c);
    const who = state === 'bad-target' ? 'enemy' : 'merc';
    const kind = state === 'bad-kind' ? 'bogus' : state === 'merc-mana' ? 'mana' : 'rejuv';
    assert.equal(mod.drinkBeltPotion(who, kind), false);
    assert.equal(JSON.stringify(c), before);
    assert.ok(mod.HeadlessEventLog.toasts.length > 0, 'manual failure must be visible');
  });
}
test('M01 hero potion and mana alias remain usable', () => {
  const { mod, c, world } = fresh();
  c.belt.heal = c.belt.mana = 1;
  assert.equal(mod.drinkBeltPotion('heal'), true);
  assert.equal(c.hero.hp, 95);
  assert.equal(mod.drinkBeltPotion('hero', 'mana'), true);
  assert.equal(c.hero.mana, 70);
  assert.equal(c.hero.mp, 70);
  assert.equal(world.hero.mana, 70);
});
test('M02 two hits in one frame rescue before the second hit (reserving last red for hero)', () => {
  const { mod, c } = fresh();
  c.hero.hp = 100; c.merc.hp = 60; c.belt.heal = 2;
  enemies(c, 32, 2);
  counter(mod, c);
  assert.equal(c.merc.hp, 41);
  assert.equal(c.belt.heal, 1);
  assert.equal(c.merc.reviveTicks, 0);
});
test('M02 frame starts by rescuing an already wounded target when >1 red available', () => {
  const { mod, c } = fresh();
  c.hero.hp = 100; c.merc.hp = 25; c.belt.heal = 2;
  enemies(c, 32, 1);
  counter(mod, c);
  assert.equal(c.merc.hp, 38);
  assert.equal(c.belt.heal, 1);
});
test('M02 last bottle keeps hero priority', () => {
  const { mod, c } = fresh();
  c.hero.hp = c.merc.hp = 25; c.belt.heal = 1;
  counter(mod, c);
  assert.equal(c.hero.hp, 73);
  assert.equal(c.merc.hp, 25);
  assert.equal(c.belt.heal, 0);
});
for (const mode of ['one-shot', 'disabled', 'empty']) {
  test(`M02 legal failure ${mode}`, () => {
    const { mod, c } = fresh();
    c.hero.hp = 100; c.merc.hp = 60; c.belt.heal = mode === 'empty' ? 0 : 1;
    if (mode === 'disabled') mod.Game.gambits[0].enabled = false;
    enemies(c, mode === 'one-shot' ? 100 : 32, mode === 'one-shot' ? 1 : 2);
    counter(mod, c);
    assert.equal(c.merc.hp, 0);
    assert.equal(c.merc.reviveTicks, 125);
    assert.equal(c.belt.heal, mode === 'empty' ? 0 : 1);
  });
}
test('M02 only one automatic heal per target per frame', () => {
  const { mod, c } = fresh();
  c.hero.hp = 100; c.merc.hp = 25; c.belt.heal = 4;
  enemies(c, 32, 2);
  counter(mod, c);
  assert.equal(c.merc.hp, 6);
  assert.equal(c.belt.heal, 3);
});
test('M02 manual and auto share the same healing-use guard', () => {
  const { mod, c } = fresh();
  c.hero.hp = 100; c.belt.heal = 4;
  assert.equal(mod.drinkBeltPotion('merc', 'heal'), true);
  enemies(c, 32, 2);
  counter(mod, c);
  assert.equal(c.merc.hp, 6);
  assert.equal(c.belt.heal, 3);
});
test('M02 75f merc auto-heal cooldown blocks frame+74 and permits frame+75', () => {
  const { mod, c } = fresh();
  c.hero.hp = 100; c.belt.heal = 3;
  counter(mod, c);
  assert.equal(c.belt.heal, 2);
  c.tick += 74; c.merc.hp = 25;
  counter(mod, c);
  assert.equal(c.merc.hp, 25);
  assert.equal(c.belt.heal, 2);
  c.tick += 1;
  counter(mod, c);
  assert.equal(c.merc.hp, 70);
  assert.equal(c.belt.heal, 1);
});
for (const [heroDr, mercDr, expected] of [[0, 0, 68], [50, 0, 68], [0, 50, 84]]) {
  test(`M03 preserve independent DR hero=${heroDr} merc=${mercDr}`, () => {
    const { mod, c } = fresh();
    c.hero.hp = c.merc.hp = 100;
    enemies(c, 32, 1);
    counter(mod, c, { damage_reduced_pct: heroDr }, { damage_reduced_pct: mercDr });
    assert.equal(c.merc.hp, expected);
  });
}
test('M01 purple clamps only the selected target', () => {
  const { mod, c } = fresh();
  c.merc.hp = 90; c.belt.rejuv = 1;
  assert.equal(mod.drinkBeltPotion('merc', 'rejuv'), true);
  assert.equal(c.merc.hp, 100);
  assert.equal(c.hero.hp, 50);
});
test('M01 full hero cannot waste a bottle', () => {
  const { mod, c } = fresh();
  c.hero.hp = c.hero.mana = 100; c.belt.rejuv = 1;
  assert.equal(mod.drinkBeltPotion('hero', 'rejuv'), false);
  assert.equal(c.belt.rejuv, 1);
});
test('M02 automatic merc rescue forbids purple fallback while hero keeps purple fallback', () => {
  const { mod, c } = fresh();
  c.hero.hp = 100; c.belt.rejuv = 1;
  counter(mod, c);
  assert.equal(c.merc.hp, 25);
  assert.equal(c.belt.rejuv, 1);
  mod.Game.gambits = [{ kind: 'self_heal', enabled: true, threshold: 60 }];
  c.hero.hp = 35;
  counter(mod, c);
  assert.equal(c.hero.hp, 100);
  assert.equal(c.hero.mana, 85);
  assert.equal(c.belt.rejuv, 0);
});
test('M02 unavailable potion status does not spam each frame', () => {
  const { mod, c } = fresh();
  c.hero.hp = 100;
  for (let i = 0; i < 100; i++) { c.tick++; counter(mod, c); }
  assert.equal(mod.HeadlessEventLog.logs.length, 1);
  assert.match(mod.HeadlessEventLog.logs[0].msg, /没有适用药水/);
});
test('M03 block still prevents damage using merc stats', () => {
  const { mod, c } = fresh();
  c.hero.hp = c.merc.hp = 100;
  enemies(c, 32, 1);
  counter(mod, c, {}, { v41BlockPct: 75 });
  assert.equal(c.merc.hp, 100);
});
test('M03 leash breaks targeting before the next hit and expires after 25 frames', () => {
  const { mod, c } = fresh();
  mod.Game.gambits = [{ kind: 'merc_leash', enabled: true, threshold: 30 }];
  c.hero.hp = 100; c.merc.hp = 25; c.mercLeashCd = 0;
  enemies(c, 10, 2);
  counter(mod, c);
  assert.equal(c.merc.hp, 47, 'leash heals once before attackers can focus the merc');
  assert.equal(c.mercLeashCd, 150);
  assert.equal(c.mercLeashEndTick, 26);
  c.tick = 25; counter(mod, c);
  assert.equal(c.merc.hp, 47, 'merc is untargetable inside the retreat window');
  c.tick = 26; counter(mod, c);
  assert.ok(c.merc.hp < 47, 'merc can be targeted after retreat expires');
});
test('M03 same-frame damage can trigger leash before the second attacker', () => {
  const { mod, c } = fresh();
  mod.Game.gambits = [{ kind: 'merc_leash', enabled: true, threshold: 30 }];
  c.hero.hp = 100; c.merc.hp = 60; c.mercLeashCd = 0;
  enemies(c, 32, 2); counter(mod, c);
  assert.equal(c.merc.hp, 50);
  assert.equal(c.mercLeashCd, 150);
});
test('M03 empty-character reset clears retreat and revive state', () => {
  const { mod, c } = fresh();
  c.mercLeashCd = 100; c.mercLeashEndTick = 100; c.merc.reviveTicks = 90;
  mod.applyEmptyLiveGameResetV4();
  assert.equal(c.mercLeashCd, 0);
  assert.equal(c.mercLeashEndTick, 0);
  assert.equal(c.merc.reviveTicks, 0);
});
function liveFixture(mod, gold = 20000, gateway = null, buildOverrides = {}) {
  const build = {
    level: 12, normalMilestonesCleared: 0, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
    primaryPoints: { P: buildOverrides.level === 1 ? 0 : 1, Q: 0, T: 0, U: 0 }, branchChoice: null,
    secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
    allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 }, activeSlotReplacements: [],
    ...buildOverrides,
  };
  const initial = mod.createFreshPioneerSessionV41({ accountId: 'rescue', domain: 'normal', slotId: 'rescue', heroName: '救护', build });
  const live = new mod.V41LiveSession({ initialSession: { ...initial, wallet: { ...initial.wallet, gold } }, catalog: mod.FORMAL_CATALOG_V41, gateway });
  mod.registerActiveV41SessionForHostV4(live);
  mod.bindShellLiveActionHostV4({ getActiveSlot: () => ({ level: 12 }) }, () => ({ getLiveWorld: () => live.getLiveWorld() }));
  return live;
}
for (const state of ['alive', 'missing', 'insufficient']) {
  test(`M03 buyback rejects ${state} without charging`, async () => {
    const { mod, c } = fresh();
    const live = liveFixture(mod, state === 'insufficient' ? 0 : 20000);
    c.merc.hp = state === 'alive' ? 25 : 0;
    if (state === 'missing') delete c.merc;
    const before = live.getSession().wallet.gold;
    assert.equal(await mod.reviveMercenaryWithGold(), false);
    assert.equal(live.getSession().wallet.gold, before);
    assert.equal(mod.Game.drawer.materials.gold, before);
  });
}
test('M03 buyback uses authoritative wallet and charges only once for concurrent clicks', async () => {
  const { mod, c } = fresh();
  const live = liveFixture(mod);
  c.merc.hp = 0; c.merc.reviveTicks = 100;
  mod.Game.drawer.materials.gold = 999999;
  const results = await Promise.all([mod.reviveMercenaryWithGold(), mod.reviveMercenaryWithGold()]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(live.getSession().wallet.gold, 20000 - 2160);
  assert.equal(c.merc.hp, 100);
  assert.equal(c.merc.reviveTicks, 0);
  mod.projectV41LoadoutToHostGameV4(live);
  assert.equal(mod.Game.drawer.materials.gold, 17840, 'projection cannot undo the payment');
});
for (const failure of ['REV_CONFLICT', 'throw']) {
  test(`M03 failed persistence ${failure} does not charge or revive`, async () => {
    const { mod, c } = fresh();
    const gateway = { adapterKind: 'test', commitEnvelopeCas: async () => {
      if (failure === 'throw') throw new Error('storage unavailable');
      return { status: failure };
    } };
    const live = liveFixture(mod, 20000, gateway);
    c.merc.hp = 0; c.merc.reviveTicks = 100;
    assert.equal(await mod.reviveMercenaryWithGold(), false);
    assert.equal(live.getSession().wallet.gold, 20000);
    assert.equal(c.merc.hp, 0);
    assert.equal(c.merc.reviveTicks, 100);
    assert.ok(!c.merc.buybackPending);
  });
}
test('M03 pending CAS does not publish payment early', async () => {
  const { mod, c } = fresh();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const live = liveFixture(mod, 20000, { adapterKind: 'test', commitEnvelopeCas: async () => { await gate; return { status: 'COMMITTED' }; } });
  c.merc.hp = 0; c.merc.reviveTicks = 1;
  const pending = mod.reviveMercenaryWithGold();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(c.merc.hp, 0);
  assert.equal(live.getSession().wallet.gold, 20000);
  assert.equal(c.merc.buybackPending, true);
  release(); assert.equal(await pending, true);
  assert.equal(c.merc.hp, 100);
  assert.equal(live.getSession().wallet.gold, 17840);
});
test('M03 loading another character clears retreat, cooldown and pending state', () => {
  const { mod, c } = fresh();
  c.mercLeashCd = 100; c.mercLeashEndTick = 100; c.merc.buybackPending = true; c.merc.reviveTicks = 90;
  const oldMerc = c.merc;
  mod.loadActiveSlotIntoLiveStateV4({ slotId: 'next', level: 12, realm: 'normal', primaryMastery: 'elementalist',
    gambits: [{ kind: 'merc_heal', enabled: true }] }, {}, {}, () => {});
  assert.notEqual(c.merc, oldMerc, 'detach in-flight request from the next character');
  assert.equal(c.mercLeashCd, 0); assert.equal(c.mercLeashEndTick, 0);
  assert.equal(c.merc.buybackPending, false); assert.equal(c.merc.reviveTicks, 0);
});
for (const mode of ['disabled', 'cooldown', 'one-shot']) {
  test(`M03 leash preserves legal failure ${mode}`, () => {
    const { mod, c } = fresh();
    mod.Game.gambits = [{ kind: 'merc_leash', enabled: mode !== 'disabled', threshold: 30 }];
    c.hero.hp = 100; c.merc.hp = 60; c.mercLeashCd = mode === 'cooldown' ? 100 : 0;
    enemies(c, mode === 'one-shot' ? 100 : 32, mode === 'one-shot' ? 1 : 2);
    counter(mod, c);
    assert.equal(c.merc.hp, 0); assert.equal(c.merc.reviveTicks, 125);
    assert.ok(!c.mercLeashEndTick);
  });
}
registerWaveCases(test, fresh, liveFixture);
function tickFixture(mod, c, camp = false, overrides = {}) {
  const slot = { level: 12, gambitPreset: 'balanced', primaryMastery: 'elementalist', realm: 'normal', _manualCampHold: true, ...overrides };
  const chronicle = { initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot,
    getCurrentDagNode: () => ({ depth: camp ? 0 : 1, type: camp ? 'camp' : 'combat' }) };
  const sess = new mod.V4LiveRuntimeSession({ accountId: 'rescue', port: null });
  sess.syncFromShellSlot(slot);
  const world = sess.getLiveWorld();
  world.frame = c.tick;
  world.enemies = [{ ...world.enemies[0], id: 'e0', life: 100, maxLife: 100, attackIntervalFrames: 999999 }];
  c.recentDmgWindow = []; c.hero.elapsed = 0; c.merc.elapsed = 0;
  enemies(c, 0, 1); c.enemies[0].totalF = 999999;
  return Object.assign(() => mod.stepLiveCombatTickV4(chronicle, sess), { chronicle });
}
test('M01 live combat does not replenish depleted belt stock', () => {
  const { mod, c } = fresh();
  c.hero.hp = c.hero.maxHp; c.merc.hp = c.merc.maxHp;
  Object.assign(c.belt, { heal: 0, mana: 2, rejuv: 0 });
  mod.Game.gambits = [{ kind: 'self_heal', enabled: false }, { kind: 'merc_heal', enabled: false }];
  const tick = tickFixture(mod, c);
  for (let i = 0; i < 5; i++) tick();
  assert.deepEqual({ ...c.belt }, { heal: 0, mana: 2, rejuv: 0 });
});
test('M03 free countdown revives exactly once, including zero countdown', () => {
  const { mod, c } = fresh();
  c.merc.hp = 0; c.merc.reviveTicks = 2;
  const tick = tickFixture(mod, c);
  tick(); assert.equal(c.merc.hp, 0); assert.equal(c.merc.reviveTicks, 1);
  tick(); assert.equal(c.merc.hp, c.merc.maxHp); assert.equal(c.merc.reviveTicks, 0);
  c.merc.hp = 0; tick();
  assert.equal(c.merc.hp, c.merc.maxHp, 'zero is ready, not a fresh 100-frame delay');
});
test('M03 retreat pauses merc offense until the end tick', () => {
  const { mod, c } = fresh();
  c.merc.hp = 100; c.mercLeashEndTick = 50;
  const tick = tickFixture(mod, c);
  for (let i = 0; i < 10; i++) tick();
  assert.equal(c.liveMercDps, 0);
  assert.equal(c.merc.elapsed, 0);
  c.tick = 50;
  for (let i = 0; i < 10; i++) tick();
  assert.ok(c.liveMercDps > 0);
});
for (const camp of [false, true]) {
  test(`M03 pending buyback excludes ${camp ? 'camp heal' : 'free countdown'}`, async () => {
    const { mod, c } = fresh();
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    const live = liveFixture(mod, 20000, { adapterKind: 'test', commitEnvelopeCas: async () => { await gate; return { status: 'COMMITTED' }; } });
    c.merc.hp = 0; c.merc.reviveTicks = 1;
    const pending = mod.reviveMercenaryWithGold();
    const tick = tickFixture(mod, c, camp); tick(); tick();
    assert.equal(c.merc.hp, 0);
    assert.equal(c.merc.reviveTicks, 1);
    release(); assert.equal(await pending, true);
    assert.equal(live.getSession().wallet.gold, 17840);
    assert.equal(c.merc.hp, c.merc.maxHp);
    tick(); assert.equal(c.merc.reviveTicks, 0);
    assert.equal(await mod.reviveMercenaryWithGold(), false);
    assert.equal(live.getSession().wallet.gold, 17840);
  });
}
test('M03 switching characters during CAS cannot revive or overwrite the next character', async () => {
  const { mod, c } = fresh();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const old = liveFixture(mod, 20000, { adapterKind: 'test', commitEnvelopeCas: async () => { await gate; return { status: 'COMMITTED' }; } });
  c.merc.hp = 0;
  const pending = mod.reviveMercenaryWithGold();
  mod.applyEmptyLiveGameResetV4();
  const next = liveFixture(mod, 500);
  c.merc.hp = 0; c.merc.reviveTicks = 77;
  release(); assert.equal(await pending, true);
  assert.equal(old.getSession().wallet.gold, 17840);
  assert.equal(next.getSession().wallet.gold, 500);
  assert.equal(mod.Game.drawer.materials.gold, 500);
  assert.equal(c.merc.hp, 0);
  assert.equal(c.merc.reviveTicks, 77);
  assert.equal(c.merc.buybackPending, false);
});
test('M03 legacy unregistered buyback still deducts once', async () => {
  const { mod, c } = fresh();
  mod.Game.drawer.materials.gold = 10000;
  mod.bindShellLiveActionHostV4({ getActiveSlot: () => ({ level: 12 }) }, () => ({}));
  c.merc.hp = 0; c.merc.reviveTicks = 100;
  assert.equal(await mod.reviveMercenaryWithGold(), true);
  assert.equal(mod.Game.drawer.materials.gold, 7840);
  assert.equal(await mod.reviveMercenaryWithGold(), false);
  assert.equal(mod.Game.drawer.materials.gold, 7840);
});
test('M03 level-up during buyback retains progression and one wave reward', async () => {
  const { mod, c } = fresh();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const drafts = [];
  const source = liveFixture(mod, 20000);
  c.merc.hp = 0; c.merc.reviveTicks = 1;
  const tick = tickFixture(mod, c, false, { xp: 14000, battleTrackMode: 'waypoint' });
  const { live, adapter } = await pairCombat(mod, tick.chronicle, source, async draft => { drafts.push(draft); await gate; });
  const published = [];
  const apply = adapter.applyIntent.bind(adapter);
  adapter.applyIntent = async (intent, publish, valid, ...rest) => {
    const result = await apply(intent, publish, valid, ...rest);
    if (publish) published.push(intent.next.wallet.gold);
    return result;
  };
  c.enemies[0].hp = 1;
  const pending = mod.reviveMercenaryWithGold();
  for (let i = 0; i < 25 && c.enemies[0].id === 'e0'; i++) tick();
  assert.notEqual(c.enemies[0].id, 'e0');
  assert.equal(c.merc.hp, 0);
  assert.equal(c.merc.reviveTicks, 1);
  assert.equal(c.hero.hp, c.hero.maxHp, 'level-up heals hero vitals');
  assert.equal(c.belt.heal, 0, 'v4.9.1 level-up does not refill belt');
  release(); assert.equal(await pending, true);
  await mod.waitForV41SettlementDrainV4();
  assert.equal(c.merc.hp, c.merc.maxHp);
  assert.equal(drafts[0].wallet.gold, 17840);
  assert.ok(!mod.HeadlessEventLog.logs.some(x => x.msg.includes('结算未完成')), mod.HeadlessEventLog.logs.map(x => x.msg).join('; '));
  assert.ok(live.getSession().build.level > 12, 'concurrent buyback must not discard the level-up');
  assert.equal(live.getSession().claimWatermark, 1);
  assert.equal(published.length, 1, 'exactly one wave publication');
  assert.ok(published[0] > 17840);
  assert.equal(live.getSession().wallet.gold, published[0], 'concurrent buyback retains the whole wave reward');
});
for (const mode of ['stocked', 'empty', 'disabled', 'oneShot', 'burst']) {
  test(`M03 endurance ${mode}`, () => {
    const report = measureRescue(fresh, mode);
    assert.deepEqual(measureRescue(fresh, mode), report);
    assert.ok(report.deathsPer100 > 0);
    assert.equal(report.healed, ['stocked', 'burst'].includes(mode) ? 3 : 0);
    if (['stocked', 'burst'].includes(mode)) assert.deepEqual(report.end, { heal: 1, rejuv: 4, mana: 0 });
    if (mode === 'empty') assert.deepEqual(report.deaths.empty, 72);
    if (mode === 'disabled') assert.deepEqual(report.deaths.disabled, 72);
    if (mode === 'oneShot') assert.deepEqual(report.deaths.oneShot, 98);
    console.log(JSON.stringify(report));
  });
}
let failures = 0;
for (const [name, fn] of cases) {
  try { await fn(); console.log(`PASS ${name}`); }
  catch (err) { failures++; console.error(`FAIL ${name}: ${err.stack}`); }
}
console.log(`${cases.length - failures}/${cases.length} rescue regression cases passed`);
if (failures) process.exitCode = 1;
