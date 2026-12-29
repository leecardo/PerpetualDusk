import { withActionTestLoadout } from './action_test_loadout.mjs';
import assert from 'node:assert/strict';
import { registerRoutes } from './live_route_matrix.mjs';

import { registerLiveSlots } from './live_slot_matrix.mjs';
import { createPairedFixture } from '../v42/material_economy_fixture.mjs';

export async function pairCombat(mod, chronicle, source, beforeCas = async () => {}) {
  const slot = chronicle.getActiveSlot();
  const state = source.getSession();
  const { cr, adapter, coord, session } = await createPairedFixture({ level: slot.level, difficulty: state.difficulty,
    gold: state.wallet.gold, prepareSession(session) { session.build = { ...state.build, branchChoice: 'none' }; } });
  Object.assign(slot, { realm: 'softcore', slotId: cr.activeSlotId, _v41SlotId: coord.slotId, _v41CreatedLogicalMs: 8800 });
  Object.assign(chronicle, cr, { slots: [slot] });
  const live = new mod.V41LiveSession({ initialSession: session, catalog: mod.FORMAL_CATALOG_V41, gateway: {
    loadEnvelope: () => adapter.loadSlot(coord),
    async commitEnvelopeCas(draft, expectedRev) {
      await beforeCas(draft);
      return adapter.commitSlotCas(coord, draft, { expectedRev });
    },
  } });
  const loaded = await live.reloadFromGateway();
  assert.ok(loaded.ok, loaded.errorCode);
  mod.registerActiveV41SessionForHostV4(live);
  mod.registerActiveV41StorageAdapterForHostV4(adapter);
  return { live, adapter };
}
export function registerWaveCases(test, fresh, liveFixture) {
function combatFixture(level = 1, primaryMasteryId = '6A', primaryClassId = 'c6_assassin', primaryMastery = 'shadow_assassin', branchChoice = 'none') {
  const { mod, c } = fresh();
  const live = liveFixture(mod, 0, null, { level, primaryClassId, primaryMasteryId });
  const getSnapshot = live.getCompiledLoadout.bind(live);
  live.getCompiledLoadout = () => withActionTestLoadout(getSnapshot(), primaryMasteryId);
  const slot = { level, primaryMastery, realm: 'normal', gambitPreset: 'survival' };
  if (level === 70) {
    const doctrine = primaryMasteryId[1];
    slot.charBuild = { doctrine, branchChoice, secSkills:[0,0,0,0], priSkills: [10,10,...(doctrine==='A'?[10,10]:[0,0]),...(doctrine==='B'?[10,10]:[0,0])] };
    if (doctrine === 'C') {
      const { aoe, single } = mod.getPrimaryDoctrineV2(primaryMastery, doctrine).slots;
      slot.charBuildV2 = { priRanks: { [aoe.id]: 10, [single.id]: 10 } };
    }
  }
  const chronicle = { initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot,
    getCurrentDagNode: () => ({ depth: 1, lvl: 1, type: 'combat' }) };
  const sess = new mod.V4LiveRuntimeSession({ accountId: 'rescue', port: null });
  sess.syncFromShellSlot(slot);
  mod.bindShellLiveActionHostV4(chronicle, () => sess);
  c.tick = 0; c.recentDmgWindow = []; c.hero.elapsed = 0; c.hero.mana = 0;
  c.merc.hp = 0; c.merc.reviveTicks = 125;
  mod.spawnZoneWaveV4(chronicle, sess);
  const w = sess.getLiveWorld();
  assert.equal(w.build.primaryMasteryId, primaryMasteryId);
  w.hero.mana = 0;
  w.persistentObjects.push({ ownerId: 'hero', pos: { x: 3.3, y: 0 }, radius: 1.5, nextTickFrame: 13,
    periodFrames: 12, remainingCharges: 8, terminationReason: null, endFrame: 120, basePulseScalar: 30, element: 'phys' });
  for (const e of c.enemies) { e.hp = e.maxHp = 100000; e.totalF = 999999; }
  for (const e of w.enemies) { e.life = e.maxLife = 100000; e.attackIntervalFrames = 999999; }
  return { chronicle, live, mod, c, w, sess, tick: () => mod.stepLiveCombatTickV4(chronicle, sess) };
}
registerRoutes(test, fresh().mod, combatFixture);
test('C01 100 consecutive live waypoint waves have exactly 100 settled rewards', async () => {
  const { c, w, chronicle, mod, tick, live: source, sess } = combatFixture(1);
  const { live } = await pairCombat(mod, chronicle, source);
  const compile = live.getCompiledLoadout.bind(live);
  live.getCompiledLoadout = () => withActionTestLoadout(compile(), '6A');
  chronicle.getActiveSlot().battleTrackMode = 'waypoint';
  w.persistentObjects.length = 0;
  mod.spawnZoneWaveV4(chronicle, sess);
  c.merc.hp = c.merc.maxHp; c.merc.reviveTicks = 0;
  let waves = 0;
  while (waves < 100 && w.frame < 30000) {
    const wave = c.enemies;
    tick();
    for (const e of w.enemies) assert.equal(e.life, c.enemies.find(t => t.id === e.id).hp);
    assert.equal(w.hero.life, c.hero.hp, `life at ${w.frame}`); assert.equal(w.hero.mana, c.hero.mana, `mana at ${w.frame}`);
    if (wave !== c.enemies) {
      assert.ok(wave.every(e => e.hp === 0));
      await mod.waitForV41SettlementDrainV4();
      assert.equal(live.getSession().claimWatermark, ++waves, `watermark at ${w.frame}: ${mod.HeadlessEventLog.logs.slice(-3).map(x => x.msg)}`);
      const level = chronicle.getActiveSlot().level;
      assert.equal(live.getSession().build.level, level, `session level at ${w.frame}`);
      assert.equal(w.build.level, level, `world level at ${w.frame}`);
      assert.equal(sess.getDomainSnapshot().build.level, level, `domain level at ${w.frame}`);
    }
  }
  console.log(`live waypoint waves=${waves} frames=${w.frame}`);
  assert.equal(waves, 100);
});
test('C01 hardcore simultaneous lethal frame settles defeat without a wave payout', async () => {
  const { c, w, sess, chronicle, tick, live } = combatFixture();
  chronicle.getActiveSlot().realm = 'hardcore';
  let defeats = 0;
  chronicle.settleDefeat = () => { defeats++; };
  const step = sess.stepLiveFrame.bind(sess);
  sess.stepLiveFrame = (...args) => {
    const result = step(...args);
    w.hero.life = 0;
    for (const e of w.enemies) e.life = 0;
    return result;
  };
  tick(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(defeats, 1); assert.equal(c.hero.hp, 0);
  assert.equal(live.getSession().claimWatermark, 0);
});
registerCastCases(test, combatFixture);
registerLiveSlots(test, fresh, combatFixture);
registerDirectCases(test, combatFixture);
registerDamageCases(test, combatFixture);
}

function registerCastCases(test, combatFixture) {
test('C04 idle regeneration retains fractions for 100 frames', () => {
  const { mod, c, w, tick } = combatFixture();
  mod.Game.gambits = ['static_field','chain_light','light_bolt','curse_lr'].map(kind => ({kind, enabled:false}));
  w.persistentObjects.length = 0;
  for (let i=0;i<100;i++) tick();
  assert.ok(Math.abs(c.hero.mana - 35) < 1e-7, String(c.hero.mana));
  assert.equal(w.activeAction, null); assert.equal(c.liveHeroDps, 0);
});
test('C02 locked manual and insufficient mana cannot cast; P commits once at 8', () => {
  const { c, w, tick } = combatFixture();
  w.persistentObjects.length = 0; c.queuedManualSkill = 'light_bolt';
  for (let i=0;i<20;i++) tick();
  assert.equal(c.liveHeroDps, 0); assert.equal(w.activeAction, null);
  c.hero.mana = 8; tick();
  assert.equal(w.activeAction.slot, 'P'); assert.equal(c.hero.skillKind, 'static_field');
  assert.ok(Math.abs(c.hero.mana - 0.35) < 1e-7);
  c.queuedManualSkill = 'chain_light'; tick();
  assert.equal(c.hero.skillKind, 'static_field'); assert.equal(w.activeAction.startFrame, 21);
});
test('C02 control, cooldown and reservation block startup', () => {
  const { c, w, tick } = combatFixture();
  c.hero.mana = c.hero.maxMana; w.hero.isHardControlled = true; tick();
  assert.equal(c.hero.state, 'idle'); w.hero.isHardControlled = false;
  w.cooldownEndFrames['6a_deploy_device'] = 3; tick(); assert.equal(w.activeAction, null);
  w.hero.reservedMana = c.hero.maxMana - 7; tick();
  assert.equal(w.activeAction, null); assert.equal(c.hero.mana, 7);
});
test('C05 instant 6A T reloads a sentry without a curse or direct damage', () => {
  const { c, w, tick } = combatFixture(70);
  const sentry = w.persistentObjects[0]; sentry.kind = 'sentry'; sentry.remainingCharges = 1;
  c.hero.mana = 40; c.queuedManualSkill = 'curse_lr'; tick();
  assert.equal(w.activeAction.slot, 'T'); assert.equal(sentry.remainingCharges, 17);
  assert.ok(c.enemies.every(e => e.hp === e.maxHp && e.lowerResistTicks === 0));
  assert.equal(c.liveHeroDps, 0);
});
test('C05 instant mine detonation keeps the kernel blast exactly once', () => {
  const { mod, c, w, tick } = combatFixture(70);
  w.build = { ...w.build, branchChoice: 'R' };
  w.persistentObjects.length = 0;
  c.hero.mana = 50; c.queuedManualSkill = 'static_field'; tick();
  assert.equal(w.persistentObjects[0].kind, 'mine');
  w.persistentObjects[0].nextTickFrame = 100; // isolate the blast from periodic damage
  assert.equal(c.enemies[0].hp, 100000);
  c.queuedManualSkill = 'chain_light';
  for (let i = 0; i < 20 && w.activeAction?.slot !== 'Q'; i++) tick();
  assert.equal(w.activeAction.slot, 'Q');
  const loss = 100000 - c.enemies[0].hp;
  const blast = w.terminationsLog.at(-1).lossyDetonationDamage;
  const pools = mod.evaluateSkillPoolsV4(w.build, w.hero.softSkills);
  const expected = blast * (1 + pools.effectiveSlotLevels.Q * 0.04) * pools.pqCrossSynergyMult.Q * (1 - w.enemies[0].resistances[1] / 100);
  assert.ok(blast > 0 && Math.abs(loss - expected) < 1e-6, `blast after fire resistance: ${loss} vs ${expected}`);
  assert.equal(c.enemies[1].hp, 100000);
  assert.ok(Math.abs(loss - c.recentDmgWindow.at(-1).heroDmg) < 1e-6);
});
test('C02 manual Q pays 16 on startup; U cooldown lasts 120 frames', () => {
  const { c, w, tick } = combatFixture(70);
  c.hero.mana = 40; c.queuedManualSkill = 'chain_light'; tick();
  assert.equal(w.activeAction.slot, 'Q'); assert.equal(w.activeAction.committedStartupPaid, 16);
  assert.ok(c.hero.mana >= 24 && c.hero.mana < 25, String(c.hero.mana));
  c.queuedManualSkill = 'light_bolt';
  for (let i = 0; i < 25 && w.activeAction?.slot !== 'U'; i++) tick();
  assert.equal(w.activeAction.slot, 'U');
  assert.equal(w.cooldownEndFrames['6a_fuse_network'], w.frame + 120);
});
test('C03 survival ward requires danger, HP threshold and enabled U', () => {
  for (const [affixes, hp, threshold, enabled, expected] of [
    [[], 70, 86, true, 'P'], [['cursed'], 100, 86, true, 'P'],
    [['conviction_aura'], 70, 86, true, 'U'], [['conviction_aura'], 70, 60, true, 'P'],
    [['fanaticism_aura'], 70, 86, false, 'P'],
  ]) {
    const { mod, c, w, tick } = combatFixture(70);
    mod.Game.gambits = [{kind:'anti_affix_ward', threshold}, {kind:'light_bolt', enabled}];
    c.hero.mana = 40; c.hero.hp = c.hero.maxHp * hp / 100; c.enemies.at(-1).affixes = affixes;
    tick(); assert.equal(w.activeAction.slot, expected, JSON.stringify([affixes, hp, threshold, enabled]));
  }
});
test('C03 static priority respects overload threshold', () => {
  for (const threshold of [2, 3]) {
    const { mod, c, w, chronicle, tick } = combatFixture(70);
    mod.Game.gambits = [{kind:'static_field', threshold}, {kind:'chain_light', threshold:2}];
    c.hero.mana = 40; c.qiCycleTicks = 100; c.shadowFadeTicks = 100; chronicle.activeSentries = 8; chronicle.trapOverloadCharges = 2;
    for (let s = 0; s < 6; s++) w.persistentObjects.push({ uid: `c03_s${s}`, kind: 'sentry', maxCountGroup: '6a_sentry', ownerId: 'hero', pos: { x: 4, y: 0 }, radius: 4, element: 'light', basePulseScalar: 40, pulseIntervalFrames: 25, nextTickFrame: 25, remainingCharges: 6, boostedPulsesRemaining: 2, terminationReason: null, endFrame: 500, createdFrame: 0 });
    chronicle.getActiveSlot().gambitPreset = 'speed';
    tick(); assert.equal(w.activeAction.slot, threshold === 2 ? 'P' : 'Q');
  }
});
}

function registerDirectCases(test, combatFixture) {
test('C01 4A P uses only kernel HP loss; immunity and local cold damage survive projection', () => {
  const strike = (immune, cold, strip = false) => {
    const { c, w, sess, live, tick } = combatFixture(70, '4A', 'c4_bloodsworn', 'zealot_penitent');
    w.persistentObjects.length = 0;
    const snap = live.getCompiledLoadout();
    live.getCompiledLoadout = () => ({ ...snap, mainHandCarrier: { actionBaseKind: 'W', basePhys: 90,
      localEd: 0, localIasPct: 0, localFlat: [0,0,cold,0,0,0] } });
    if (immune) for (const e of w.enemies) e.resistances = Array(6).fill(150);
    if (strip) c.enemies[0].lowerResistTicks = 150;
    const step = sess.stepLiveFrame.bind(sess);
    let kernel;
    sess.stepLiveFrame = (...args) => {
      const result = step(...args); kernel = w.enemies.map(e => e.life); return result;
    };
    c.hero.mana = 8; c.queuedManualSkill = 'static_field'; tick();
    const act = w.activeAction;
    for (let i = 0; i < 30 && !act.currentSegment; i++) tick();
    assert.equal(act.currentSegment, 1);
    assert.deepEqual(c.enemies.map(e => e.hp), kernel);
    return 100000 - kernel[0];
  };
  const plain = strike(false, 0);
  assert.ok(plain > 0); assert.equal(strike(true, 0), 0);
  assert.ok(strike(false, 500) > plain);
  assert.ok(strike(false, 0, true) > plain);
  assert.equal(strike(true, 0, true), 0);
});
test('C01 swapping carriers clears stale flat, ED and crit bonuses', () => {
  const { live, w, sess } = combatFixture(70);
  const snap = live.getCompiledLoadout();
  const flat = [1,2,3,4,5,6];
  const weapon = { actionBaseKind:'W', basePhys:100, localEd:1, localFlat:flat, localIasPct:0, localCritChance:0.125 };
  live.getCompiledLoadout = () => ({ ...snap, mainHandCarrier:weapon, offHandCarrier:weapon,
    globalCritChance:0.15, globalCritMultiBonus:0.4 });
  sess.syncLoadoutToLiveWorld();
  assert.deepEqual(w.hero.weaponOffLocalFlat, flat); assert.equal(w.hero.weaponMainCrit, 0.175);
  assert.equal(w.hero.globalCritChance, 0.15); assert.equal(w.hero.globalCritMultiBonus, 0.4);
  live.getCompiledLoadout = () => ({ ...snap, mainHandCarrier:null, offHandCarrier:null });
  sess.syncLoadoutToLiveWorld();
  assert.equal(w.hero.weaponMainLocalFlat, undefined); assert.equal(w.hero.weaponOffLocalFlatFire, 0);
  assert.equal(w.hero.weaponMainLocalEd, 0); assert.equal(w.hero.weaponOffCrit, 0.05);
});
test('C01 posture scales committed direct, multi and projectile routes once', () => {
  for (const [id, cls, primary, key] of [['4A','c4_bloodsworn','zealot_penitent','static_field'],
    ['4A','c4_bloodsworn','zealot_penitent','chain_light'], ['7A','c7_ranger','valkyrie_ranger','static_field']]) {
    const route = preset => {
      const { c, w, chronicle, tick } = combatFixture(70, id, cls, primary);
      chronicle.getActiveSlot().gambitPreset = preset;
      if (id === '4A' && key === 'chain_light') w.hero.secondaryResource = 4;
      c.hero.mana = 50; c.queuedManualSkill = key; tick();
      return w.activeAction.routeMultiplier;
    };
    assert.ok(Math.abs(route('speed') / route('survival') - 1.12 / 0.92) < 1e-8, id + key);
  }
});
}

function registerDamageCases(test, combatFixture) {
test('C01 lethal poison credits remaining life once without another heal or counter', () => {
  const { c, w, tick, live } = combatFixture(70, '2B', 'c2_necromancer', 'necrotic_artifice');
  w.persistentObjects.length = 0;
  const snap = live.getCompiledLoadout();
  live.getCompiledLoadout = () => ({ ...snap, lifeOnHit: 7, lifeRegenPerSec: 0, lifeLeechPct: 0 });
  c.hero.hp = c.hero.maxHp - 40; c.hero.mana = 60; c.queuedManualSkill = 'static_field';
  for (let i = 0; i < 20 && !w.enemies[0].ailments.length; i++) tick();
  assert.ok(w.enemies[0].ailments.length);
  while (w.frame % 5 !== 4) tick();
  const corpses = w.corpses.length;
  c.enemies[0].hp = 1; c.enemies[0].totalF = 1;
  const hp = c.hero.hp;
  tick();
  assert.equal(c.hero.hp, hp); assert.equal(w.enemies[0].life, 0);
  assert.equal(c.recentDmgWindow.at(-1).dmg, 1);
  tick(); assert.equal(w.lootDropsCount, 1); assert.equal(w.corpses.length, corpses + 1);
});
test('C01 mine T retargets without rearming or resetting its timer', () => {
  const { c, w, tick } = combatFixture(70, '6A', 'c6_assassin', 'shadow_assassin', 'R');
  const mine = Object.assign(w.persistentObjects[0], { kind: 'mine', pos: { x: 93, y: 0 } });
  c.hero.mana = 60; c.queuedManualSkill = 'curse_lr'; tick();
  assert.equal(w.activeAction.slot, 'T'); assert.equal(mine.pos.x, w.enemies[0].x);
  assert.equal(mine.nextTickFrame, 13); assert.equal(mine.remainingCharges, 8); assert.equal(mine.endFrame, 120);
});
test('C01 frame trace: exactly one advance and matching HP by ID after reorder', () => {
  const { c, w, sess, tick } = combatFixture();
  const step = sess.stepLiveFrame.bind(sess);
  const target = w.enemies.at(-1);
  const trace = [];
  sess.stepLiveFrame = (...args) => {
    const before = target.life;
    const result = step(...args);
    trace.push([w.frame, before - target.life]);
    return result;
  };
  for (let frame = 1; frame <= 100; frame++) {
    const before = target.life;
    tick();
    assert.equal(w.frame, frame);
    trace.at(-1).push(before - target.life);
  }
  assert.equal(trace.length, 100);
  console.log('C01 [frame,kernel,final]', JSON.stringify(trace.filter(([, k, f]) => k || f)));
  assert.ok(trace.some(([, kernel]) => kernel > 0), 'pulse must reach the tracked enemy');
  for (const [, kernel, final] of trace) if (kernel > 0) assert.equal(final, kernel);
  const net = c.enemies.reduce((n, e) => n + e.maxHp - e.hp, 0);
  assert.ok(Math.abs(c.recentDmgWindow.reduce((n, x) => n + x.dmg, 0) - net) < 1e-6);
  c.enemies.reverse(); c.enemies[0].hp = 88888;
  tick();
  for (const e of w.enemies) assert.equal(e.life, c.enemies.find(x => x.id === e.id).hp, e.id);
});
test('C01 tentative kernel kill cannot grant XP or loot to a surviving target', () => {
  const { c, w, tick } = combatFixture();
  for (let i = 0; i < 100; i++) {
    for (const e of w.enemies) e.life = 1;
    tick();
    assert.ok(c.enemies.every(e => e.hp > 0));
    assert.equal(w.xpGained, 0, `frame ${w.frame}`);
    assert.equal(w.lootDropsCount, 0);
    assert.equal(w.corpses.length, 0);
    assert.ok(w.enemies.every(e => !e.deathSettled));
  }
});
test('C01 confirmed death settles on the same frame only once', () => {
  const { c, w, tick } = combatFixture();
  c.enemies[0].hp = 1;
  for (let i = 0; i < 100 && c.enemies[0].hp > 0; i++) tick();
  assert.equal(c.enemies[0].hp, 0);
  assert.equal(w.xpGained, 40);
  tick();
  assert.equal(w.xpGained, 40); assert.equal(w.lootDropsCount, 1);
  assert.equal(w.corpses.length, 1);
});
test('C01 empty host wave never spawns a session pack; standalone still does', () => {
  const { w, sess } = combatFixture();
  w.enemies = [];
  sess.stepLiveFrame(true, 'shell');
  assert.equal(w.enemies.length, 0);
  sess.stepLiveFrame();
  assert.equal(w.enemies.length, 1);
  assert.match(w.enemies[0].id, /^v4_w/);
});
registerEffectCases(test, combatFixture);
}

function registerEffectCases(test, combatFixture) {
for (const miss of [false, true]) test(`C01 7A P waits for collision, miss=${miss}`, () => {
  const { live, c, w, tick } = combatFixture(70, '7A', 'c7_ranger', 'valkyrie_ranger');
  w.persistentObjects.length = 0;
  w.enemies.forEach((e, i) => { e.x = 8; e.y = i * 6; });
  const snap = live.getCompiledLoadout();
  live.getCompiledLoadout = () => ({ ...snap, lifeOnHit: 7, lifeRegenPerSec: 0, lifeLeechPct: 0 });
  c.hero.hp = c.hero.maxHp - 20;
  const hp = c.hero.hp;
  c.hero.mana = 8; c.queuedManualSkill = 'static_field';
  for (let i = 0; i < 30 && !w.projectiles.length; i++) tick();
  assert.equal(w.projectiles.length, 1);
  assert.equal(c.enemies[0].hp, 100000, 'launch');
  assert.equal(c.hero.hp, hp, 'no healing at launch');
  if (miss) w.enemies[0].y = -6;
  for (let i = 0; i < 30 && w.projectiles.length; i++) tick();
  assert.equal(w.projectiles.length, 0);
  assert.equal(c.recentDmgWindow.length, miss ? 0 : 1);
  assert.equal(c.enemies[0].hp < 100000, !miss);
  assert.equal(c.hero.hp, hp + (miss ? 0 : 7));
});
test('C01 4A Q resolves each segment three frames apart', () => {
  const { c, w, tick } = combatFixture(70, '4A', 'c4_bloodsworn', 'zealot_penitent');
  w.persistentObjects.length = 0;
  w.hero.secondaryResource = 4;
  c.hero.mana = 16; c.queuedManualSkill = 'chain_light'; tick();
  const act = w.activeAction;
  assert.equal(act.totalSegments, 2);
  const frames = [];
  for (let i = 0; i < 30 && act.currentSegment < 2; i++) {
    const before = c.enemies[0].hp; tick();
    if (before > c.enemies[0].hp) frames.push(w.frame);
  }
  assert.equal(frames.length, 2); assert.equal(frames[1] - frames[0], 3);
});
test('C01 summon kill capped to HP, no repeated credit or phantom merc', () => {
  const { c, w, tick } = combatFixture();
  c.enemies[0].hp = w.enemies[0].life = 5;
  for (const category of ['Beast', 'Mercenary']) w.companions.push({ category, state: 'ACTIVE',
    nextActionFrame: 1, actionIntervalFrames: 25, attackScalar: 100, life: 100 });
  tick(); tick();
  assert.equal(c.enemies[0].hp, 0);
  assert.equal(c.enemies[1].hp, 100000);
  assert.equal(w.xpGained, 40); assert.equal(w.corpses.length, 1);
  assert.equal(c.recentDmgWindow.length, 1); assert.equal(c.recentDmgWindow[0].heroDmg, 5);
});
for (const mode of ['independent', 'no mana', 'primary', 'pierce']) test(`C01 projectile: ${mode}`, () => {
  const { live, mod, c, w, sess, tick } = combatFixture();
  if (mode === 'pierce') {
    w.enemies[1].x = 4.7; w.enemies[1].y = 0;
    for (const e of w.enemies.slice(2)) e.y = 10;
  }
  const batch = mod.spawnProjectileBatchV4({ batchId: 'test', rootId: 'independent', ownerId: 'hero',
    origin: { x: 0, y: 0 }, targetPos: w.enemies[0], count: 1, pierce: mode === 'pierce' ? 1 : 0, speedPerFrame: 3.3, effectiveSkillLevel: 1 });
  w.projectiles.push(...batch.projectiles); w.projectileBatches.test = batch.tracker;
  batch.tracker.heroActionBatch = mode === 'primary' || mode === 'pierce';
  c.hero.mana = mode === 'independent' ? 10 : 0;
  w.hero.mana = 10; // Deliberately stale kernel balance must not authorize a proc.
  const snap = live.getCompiledLoadout();
  live.getCompiledLoadout = () => ({ ...snap, equipmentTriggers: [{
      triggerId: 'hero:test', ownerId: 'hero', sourceSlotOrder: 1,
      hook: 'on_effective_hit', allowedBases: ['S'], maxDepth: 1, personalIcdFrames: 10,
      independentManaCost: 3, baseChance: 1, damageScalar: 28, element: 'light' }] });
  tick();
  const fired = sess.getLastTelemetry().triggerCounters.find(t => t.sourceId === 'hero:test')?.actualExecuted;
  assert.equal(fired, mode === 'independent' ? 1 : 0);
  const loss = 100000 - c.enemies[0].hp;
  if (mode === 'pierce') {
    const pierced = 100000 - c.enemies[1].hp;
    assert.ok(loss > 0 && pierced > 0 && Math.abs(c.recentDmgWindow[0].dmg - pierced - loss) < 1e-6);
    return;
  }
  assert.ok(loss > (fired ? 28 : 0), `projectile + proc: ${loss}`);
  if (fired) assert.ok(c.hero.mana >= 7 && c.hero.mana < 8, `mana: ${c.hero.mana}`);
  assert.ok(Math.abs(c.recentDmgWindow[0].dmg - loss) < 1e-6);
  tick(); assert.equal(c.recentDmgWindow.length, 1);
});
}
