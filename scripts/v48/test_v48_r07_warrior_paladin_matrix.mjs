import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { buildCanonicalHeroBuild } from '../v41/balance_loadout_presets.mjs';

const { api, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/hostSession/manualSkillPreemptV43';
  export * from './src/core-sim/v4/uiProjection/tacticsDecisionTelemetryV44';
  export * from './src/core-sim/v4/hostSession/shellTriMasteryTacticsV46';
  export * from './src/core-sim/v4/hostSession/v4WorldHeroSyncV43';
  export * from './src/core-sim/v4/itemization/loadoutConservationV41';
  export { primaryNumbersHtml } from './src/ui-shell/controllers/masteryNumbers';
`);

const makePM = (id) => api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);

function makeWorld(id, branch, enemies, opts = {}) {
  const build = buildCanonicalHeroBuild(api, makePM(id), branch, opts.level ?? 75);
  for (const k of ['P', 'Q', 'T', 'U']) {
    if (opts[`${k.toLowerCase()}Points`] !== undefined) build.primaryPoints[k] = opts[`${k.toLowerCase()}Points`];
  }
  const w = api.createInitialBattleWorldV4({
    build,
    rng: api.createRngStreamsV4(opts.seed ?? 42),
    enemies: enemies.map(e => ({ resistances: [0, 0, 0, 0, 0, 0], ailments: [], deathSettled: false, ...e })),
  });
  Object.assign(w.hero, { mana: 200, maxMana: 200, manaRegenPerSec: 0, ...(opts.hero ?? {}) });
  return w;
}

function drainAction(w) {
  const events = [];
  while (w.activeAction) {
    const r = api.stepFrameV4(w, { choose: () => null });
    if (r.stage?.events) events.push(...r.stage.events);
  }
  return events;
}

function verify4ADualWieldAndWhirlwind() {
  const baseHero = {
    dualWieldWeapons: true, activeHandToggle: 'main',
    weaponMainPhys: 200, weaponOffPhys: 80, mainHandLocalIasPct: 0, offHandLocalIasPct: 60,
    globalIasPct: 0, globalCritChance: -1, weaponMainCrit: 0, weaponOffCrit: 0, secondaryResourceMax: 10,
  };
  for (const branch of ['L', 'R']) {
    const wP = makeWorld('4A', branch, [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { ...baseHero, secondaryResource: 0 } });
    api.stepFrameV4(wP, { choose: () => ({ slot: 'P', multiplier: 1 }) });
    const fMain = wP.activeAction.endFrame - wP.activeAction.startFrame;
    assert.equal(wP.activeAction.activeHand, 'main');
    drainAction(wP);
    const dmgMain = 1e6 - wP.enemies[0].life;
    assert.equal(wP.hero.secondaryResource, 2);

    api.stepFrameV4(wP, { choose: () => ({ slot: 'P', multiplier: 1 }) });
    const fOff = wP.activeAction.endFrame - wP.activeAction.startFrame;
    assert.equal(wP.activeAction.activeHand, 'off');
    drainAction(wP);
    const dmgOff = 1e6 - wP.enemies[0].life - dmgMain;
    assert.ok(fOff < fMain && dmgMain > dmgOff * 1.5 && wP.hero.secondaryResource === 4);

    for (const killA of [false, true]) {
      const w = makeWorld('4A', branch, [
        { id: 'A', x: 2, y: 0, life: killA ? 50 : 1e6, maxLife: 1e6 },
        { id: 'B', x: 3, y: 0, life: 1e6, maxLife: 1e6 },
        { id: 'C', x: 4, y: 0, life: 1e6, maxLife: 1e6 },
      ], { hero: { ...baseHero, secondaryResource: 6 } });
      api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
      assert.equal(w.hero.secondaryResource, 2);
      const segHits = [];
      for (let f = 0; f < 25 && w.activeAction; f++) {
        const hitEvs = api.stepFrameV4(w, { choose: () => null }).stage?.events.filter(e => e.kind === 'hit_resolved') ?? [];
        if (hitEvs.length > 0) segHits.push(hitEvs.map(h => h.targetId));
      }
      assert.equal(segHits.length, branch === 'R' ? 4 : 2);
      assert.equal(w.hero.secondaryResource, 3);
      if (killA) {
        assert.equal(segHits[0][0], 'A');
        assert.equal(segHits[1][0], 'B');
        assert.ok(!segHits[1].includes('A'));
      }
      w.hero.secondaryResource = 6;
      api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
      assert.equal(w.activeAction.activeHand, 'off');
    }
  }
}

function verify4ATParryAndDiscount() {
  const wT = makeWorld('4A', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], {
    tPoints: 15, hero: { gearParryChance: 0.10, weaponParryChance: 0.10, secondaryResource: 0, secondaryResourceMax: 10 },
  });
  api.stepFrameV4(wT, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.equal(wT.hero.secondaryResource, 2);
  assert.equal(api.applyHeroHardControlV43(wT, 20), 0);
  const parryEnd = wT.hero.parry4AWindowEndFrame;
  api.resolveDefenseReactionV4(wT, wT.enemies[0], 'on_parry', []);
  assert.equal(wT.hero.parry4AWindowEndFrame, parryEnd + 20);
  assert.ok(1e6 - wT.enemies[0].life > 0);
  api.resolveDefenseReactionV4(wT, wT.enemies[0], 'on_parry', []);
  assert.equal(wT.hero.parry4AWindowEndFrame, parryEnd + 20);
  const discEnd = wT.hero.whirlwind4ARageDiscountEndFrame;
  wT.activeAction = null; wT.frame = discEnd - 2; wT.hero.secondaryResource = 3;
  api.stepFrameV4(wT, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.equal(wT.activeAction?.slot, 'Q');
  wT.activeAction = null; wT.frame = discEnd - 1; wT.hero.secondaryResource = 3; wT.hero.mana = 200;
  api.stepFrameV4(wT, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.equal(wT.activeAction, null);
  assert.equal(wT.hero.secondaryResource, 3);
  assert.equal(wT.hero.mana, 200);
}

function verify4B() {
  for (const branch of ['L', 'R']) {
    const wUnsafe = makeWorld('4B', branch, [{
      id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6,
      ailments: [{ instanceId: 'bleed_1', element: 'phys', unamplifiedBasePerSec: 100, remainingFrames: 120, dotMultiplier: 1.25 }],
    }], { hero: { life: branch === 'L' ? 380 : 250, maxLife: 1000 } });
    assert.equal(api.evaluateDecisionPointSlotOutcomesV44({ worldBeforeOrAtDecision: wUnsafe, wasIdleAtDecisionStart: true, chosenSlot: 'P' })
      .find(o => o.slot === 'Q')?.nonCastReason, 'mana_or_life_shortage');

    const wNoBleed = makeWorld('4B', branch, [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { life: 1000, maxLife: 1000 } });
    assert.equal(api.evaluateDecisionPointSlotOutcomesV44({ worldBeforeOrAtDecision: wNoBleed, wasIdleAtDecisionStart: true, chosenSlot: 'P' })
      .find(o => o.slot === 'Q')?.nonCastReason, 'secondary_resource_unmet');

    const w = makeWorld('4B', branch, [{ id: 'A', x: 2, y: 0, life: 300000, maxLife: 1e6 }], {
      tPoints: 15, hero: { life: 430, maxLife: 1000, shield: 0, attackLeechRate: 0.10, globalCritChance: -1, weaponMainCrit: 0 },
    });
    for (let i = 0; i < 4; i++) {
      api.stepFrameV4(w, { choose: () => ({ slot: 'P', multiplier: 1 }) });
      drainAction(w);
    }
    assert.equal(w.enemies[0].ailments.filter(a => a.instanceId.startsWith('bleed_')).length, 3);

    const lifeBeforeT = w.hero.life;
    api.stepFrameV4(w, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    assert.equal(w.hero.pending4BQLifeRefundRatio, 0.5);
    assert.equal(w.activeAction.executeUnder35Mult, 1.18);
    drainAction(w);
    assert.ok(w.hero.life > lifeBeforeT);

    w.hero.life = branch === 'R' ? 420 : 800; w.hero.shield = 0;
    const ledgerBefore = w.resourceLedger.length;
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    const recs = w.resourceLedger.slice(ledgerBefore);
    assert.ok(recs.some(r => r.resource === 'life' && r.kind === 'active_pay' && r.actualPaid > 0));
    assert.ok(recs.some(r => r.resource === 'life' && r.kind === 'refund' && r.after > r.before));
    assert.ok(w.hero.life >= 1);
    if (branch === 'R') assert.ok(w.hero.shield > 0 && w.hero.shield <= w.hero.maxLife * 0.35 + 1e-6);
    assert.equal(drainAction(w).filter(e => e.detail === '4b_bleed_rend').length, 1);
  }
  const wDead = makeWorld('4B', 'R', [
    { id: 'A', x: 2, y: 0, life: 1, maxLife: 1e6, ailments: [{ instanceId: 'bleed_1', element: 'phys', unamplifiedBasePerSec: 100, remainingFrames: 120, dotMultiplier: 1.25 }] },
    { id: 'B', x: 3, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { life: 1000, maxLife: 1000 } });
  api.stepFrameV4(wDead, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  wDead.enemies[0].life = 0;
  assert.equal(drainAction(wDead).filter(e => e.detail === '4b_bleed_rend').length, 0);
  assert.equal(wDead.enemies[1].ailments.length, 0);
  assert.doesNotMatch(api.primaryNumbersHtml(makePM('4B')), /失败×0\.7/);
}

function verify4C() {
  for (const [branch, need] of [['L', 2], ['R', 3]]) {
    for (const route of ['default', 'host', 'manual']) {
      for (const held of [0, need - 1, need]) {
        const w = makeWorld('4C', branch, [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], {
          hero: { secondaryResource: held, secondaryResourceMax: 10 },
        });
        for (const s of ['P', 'T', 'U']) w.cooldownEndFrames[makePM('4C').slots[s].skillId] = 50;
        if (route === 'manual') {
          assert.equal(api.prepareManualSkillPreemptionBeforeStepV43(w, { queuedManualSkill: 'chain_light', tick: 0 }), held >= need ? 'Q' : null);
        }
        api.stepFrameV4(w, route === 'default' ? {} : { choose: () => ({ slot: 'Q', multiplier: 1 }) });
        assert.equal(w.activeAction?.slot === 'Q', held >= need, `4C-${branch} ${route} ${held}/${need}`);
        assert.equal(w.hero.secondaryResource, held >= need ? held - need : held);
        if (held < need) assert.equal(w.hero.mana, 200);
      }
    }
    const wTel = makeWorld('4C', branch, [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { secondaryResource: need - 1, secondaryResourceMax: 10 } });
    assert.equal(api.evaluateDecisionPointSlotOutcomesV44({ worldBeforeOrAtDecision: wTel, wasIdleAtDecisionStart: true, chosenSlot: 'P' })
      .find(o => o.slot === 'Q')?.nonCastReason, 'secondary_resource_unmet');
  }

  const wInt = makeWorld('4C', 'R', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { hero: { secondaryResource: 3, secondaryResourceMax: 10 } });
  api.stepFrameV4(wInt, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  api.applyHeroHardControlV43(wInt, 10);
  api.stepFrameV4(wInt, { choose: () => null });
  assert.equal(wInt.activeAction, null);
  assert.equal(wInt.enemies[0].life, 1e6);

  const wRet = makeWorld('4C', 'R', [
    { id: 'A', x: 2, y: 0, life: 100, maxLife: 100 }, { id: 'B', x: 3, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { secondaryResource: 3, secondaryResourceMax: 10, globalCritChance: -1, weaponMainCrit: 0 } });
  api.stepFrameV4(wRet, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  wRet.enemies[0].life = 0;
  drainAction(wRet);
  assert.ok(1e6 - wRet.enemies[1].life > 0 && wRet.enemies[1].sunderedArmor);

  const pack = [
    { id: 'T', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'E1', x: 2.5, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'E2', x: 3.0, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'E3', x: 3.5, y: 0, life: 1e6, maxLife: 1e6 },
    { id: 'E4', x: 5.0, y: 0, life: 1e6, maxLife: 1e6 },
  ];
  const runFlanks = (list) => {
    const w = makeWorld('4C', 'R', list, { hero: { secondaryResource: 5, secondaryResourceMax: 10, globalCritChance: -1, weaponMainCrit: 0 } });
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    if (w.activeAction) w.activeAction.targetId = 'T';
    drainAction(w);
    return Object.fromEntries(w.enemies.map(e => [e.id, Math.round(1e6 - e.life)]));
  };
  const f1 = runFlanks(pack);
  assert.deepEqual(f1, runFlanks([pack[0], pack[4], pack[3], pack[2], pack[1]]));
  assert.ok(f1.E1 > f1.E4);

  const run4CLevel = (qPoints) => {
    const w = makeWorld('4C', 'R', [{ id: 'Boss', x: 2, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true }], {
      qPoints, hero: { secondaryResource: 5, secondaryResourceMax: 10, globalCritChance: -1, weaponMainCrit: 0, v41DefenseWired: true, weaponMainPhys: 260 },
    });
    api.stepFrameV4(w, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
    drainAction(w);
    return 1e6 - w.enemies[0].life;
  };
  assert.ok(run4CLevel(13) > run4CLevel(12));
}

function verify5A() {
  for (const branch of ['L', 'R']) {
    const cap = branch === 'R' ? 5 : 3;
    const w = makeWorld('5A', branch, [
      { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 },
      { id: 'B', x: 8, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true },
    ], { tPoints: 15, hero: { retargeted6ATargetId: 'B', activeAuraId: '5a_aura_concentration' } });
    for (let i = 0; i < cap + 1; i++) {
      w.activeAction = null;
      api.stepFrameV4(w, { choose: () => ({ slot: 'P', multiplier: 1 }) });
    }
    const activeHammers = w.persistentObjects.filter(o => o.kind === 'hammer' && o.terminationReason === null);
    assert.equal(activeHammers.length, cap);
    assert.ok(activeHammers.every(h => h.pos.x === 8));

    w.enemies[1].x = 12;
    const prevNextTick = activeHammers[0].nextTickFrame;
    w.activeAction = null;
    api.stepFrameV4(w, { choose: () => ({ slot: 'T', multiplier: 1 }) });
    assert.equal(activeHammers[0].pos.x, 12);
    assert.equal(activeHammers[0].nextTickFrame, prevNextTick);
    assert.equal(activeHammers[0].extendedOnce, true);
    assert.equal(activeHammers[0].fastPeriodPulsesRemaining, 3);
    const manaBefore = w.hero.mana;
    w.activeAction = null;
    api.stepFrameV4(w, { choose: () => ({ slot: 'P', multiplier: 1 }) });
    assert.equal(w.hero.mana, manaBefore);
  }

  const wQ = makeWorld('5A', 'L', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'B', x: 8, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true },
  ], { hero: { activeAuraId: '5a_aura_concentration', retargeted6ATargetId: 'B' } });
  api.stepFrameV4(wQ, { choose: () => ({ slot: 'P', multiplier: 1 }) });
  wQ.activeAction = null;
  api.stepFrameV4(wQ, { choose: () => ({ slot: 'Q', multiplier: 1 }) });
  assert.ok(1e6 - wQ.enemies[1].life > 0 && wQ.enemies[0].life === 1e6);

  const runPulse = (enemies) => {
    const w = makeWorld('5A', 'R', enemies, { hero: { activeAuraId: '5a_aura_concentration' } });
    w.persistentObjects.push({
      uid: 'h_solo', kind: 'hammer', ownerId: 'hero', carrierId: null, pos: { x: 2, y: 0 },
      spawnFrame: 0, endFrame: 200, initialLifetimeFrames: 200, periodFrames: 12, nextTickFrame: 1,
      maxCountGroup: '5a_hammers', maxGroupInstances: 5, element: 'magic', basePulseScalar: 100,
      radius: 4, remainingCharges: null, terminationReason: null,
    });
    api.stepFrameV4(w, { choose: () => null });
    return 1e6 - w.enemies.find(e => e.id === 'Boss').life;
  };
  const dmgPack = runPulse([{ id: 'Add', x: 2, y: 0, life: 1, maxLife: 100 }, { id: 'Boss', x: 2, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true }]);
  const dmgSolo = runPulse([{ id: 'Boss', x: 2, y: 0, life: 1e6, maxLife: 1e6, isEliteOrBoss: true }]);
  assert.ok(dmgSolo > dmgPack * 2);
}

function verify5B() {
  const wU = makeWorld('5B', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], {
    uPoints: 1, hero: { shieldBlockChance: 0.25, gearBlockChance: 0.25, equippedShieldPhys: 50 },
  });
  api.stepFrameV4(wU, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  const b1 = wU.hero.shieldBlockChance;
  wU.activeAction = null; wU.cooldownEndFrames['5b_holy_thorns'] = 0;
  api.stepFrameV4(wU, { choose: () => ({ slot: 'U', multiplier: 1 }) });
  assert.equal(wU.hero.shieldBlockChance, b1);

  const run5BP = (mhPhys, mhEd, shPhys) => {
    const wB = makeWorld('5B', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], {
      hero: {
        weaponMainPhys: mhPhys, weaponMainLocalEd: mhEd, weaponMainLocalFlat: [500, 0, 0, 0, 0, 0],
        equippedShieldPhys: shPhys, equippedShieldLocalEd: 0.5, shieldFlat: [0, 0, 0, 0, 0, 0],
        globalCritChance: -1, weaponMainCrit: 0,
      },
    });
    api.stepFrameV4(wB, { choose: () => ({ slot: 'P', multiplier: 1 }) });
    drainAction(wB);
    return 1e6 - wB.enemies[0].life;
  };
  assert.equal(run5BP(10, 0, 80), run5BP(900, 2.0, 80));
  assert.ok(run5BP(10, 0, 160) > run5BP(10, 0, 80) * 1.5);

  const w5BT = makeWorld('5B', 'R', [
    { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'B', x: 8, y: 0, life: 1e6, maxLife: 1e6 },
  ], { hero: { equippedShieldPhys: 80, retargeted6ATargetId: 'B' } });
  api.stepFrameV4(w5BT, { choose: () => ({ slot: 'T', multiplier: 1 }) });
  assert.ok(1e6 - w5BT.enemies[1].life > 0 && w5BT.enemies[0].life === 1e6);

  const wNoSh = makeWorld('5B', 'L', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6, attackDamage: 100, attackIntervalFrames: 1, nextAttackFrame: 1 }], {
    hero: { shieldBlockChance: 0.75, dodgeChance: 0, weaponParryChance: 0 },
  });
  wNoSh.equipmentLoadout = { mainHand: { itemId: 'sw', slotKind: 'weapon', category: 'one_hand_sword', basePhys: 50 } };
  let blocked = 0;
  for (let i = 0; i < 20; i++) blocked += api.stepFrameV4(wNoSh, { choose: () => null }).stage.events.filter(e => e.detail === 'on_block').length;
  assert.equal(blocked, 0);
}

function verify5CAndDeterminism() {
  const runWrath = (enemies) => {
    const w = makeWorld('5C', 'L', enemies, { hero: { hymnTrinityActiveV46: true, hymnWrathNextPulseFrameV46: 1, globalCritChance: -1 } });
    api.stepFrameV4(w, { choose: () => null });
    return Object.fromEntries(w.enemies.map(e => [e.id, Math.round(1e6 - e.life)]));
  };
  const eFar = { id: 'Far', x: 10, y: 0, life: 1e6, maxLife: 1e6 };
  const eMid = { id: 'Mid', x: 6, y: 0, life: 1e6, maxLife: 1e6 };
  const eNear = { id: 'Near', x: 2, y: 0, life: 1e6, maxLife: 1e6 };
  assert.deepEqual(runWrath([eFar, eMid, eNear]), runWrath([eNear, eMid, eFar]));

  const wMerc = makeWorld('5C', 'R', [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }], { tPoints: 5 });
  wMerc.companions.push({
    uid: 'merc#1', category: 'Mercenary', role: 'mercenary', summonCapCost: 0, constructCapCost: 0,
    state: 'ACTIVE', life: 500, maxLife: 500, attackScalar: 20, actionIntervalFrames: 15, nextActionFrame: 15,
    reviveEndFrame: null, pos: { x: 1, y: 0 },
  });
  wMerc.hero.enemyStatusV46 = {
    stackedModeV46: true, curses: { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 },
    dots: {}, dotStacksV46: [],
    mercDotStacksV46: [
      { kind: 'poison', remainingFrames: 50, dps: 10, sourceEnemyId: 'A' },
      { kind: 'poison', remainingFrames: 50, dps: 10, sourceEnemyId: 'A' },
    ],
  };
  assert.equal(api.captureLiveTriMasterySnapV46(wMerc).needCleanse5CT, true);

  for (const branch of ['L', 'R']) {
    const wIdle = makeWorld('5C', branch, [
      { id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6 }, { id: 'B', x: 3, y: 0, life: 1e6, maxLife: 1e6 },
    ], { hero: { maxMana: 300, mana: 300, manaRegenPerSec: 18, secondaryResource: 0, secondaryResourceMax: 4 } });
    let sawU = false, sawQ = false, maxSyl = 0;
    for (let f = 0; f < 220; f++) {
      api.stepFrameV4(wIdle, {});
      sawU ||= Boolean(wIdle.hero.hymnTrinityActiveV46);
      maxSyl = Math.max(maxSyl, wIdle.hero.secondaryResource);
      sawQ ||= wIdle.activeAction?.skillId === '5c_hymn_crescendo';
    }
    assert.ok(sawU && maxSyl === 4 && sawQ);
    assert.ok(wIdle.hero.maxMana - wIdle.hero.reservedMana >= Math.ceil(wIdle.hero.maxMana * 0.18));
    assert.equal(Boolean(wIdle.hero.allyFortitudeAuraV46), branch === 'R');
  }

  for (const id of ['4A', '4B', '4C', '5A', '5B', '5C']) {
    for (const branch of ['L', 'R']) {
      const run = (emitStage) => {
        const w = makeWorld(id, branch, [
          { id: 'A', x: 2, y: 0, life: 50000, maxLife: 50000 },
          { id: 'B', x: 3, y: 0, life: 50000, maxLife: 50000, isEliteOrBoss: true },
        ], {
          seed: 777, hero: {
            maxMana: 300, mana: 300, manaRegenPerSec: 15,
            dualWieldWeapons: id === '4A', equippedShieldPhys: id === '5B' ? 90 : 0, shieldBlockChance: id === '5B' ? 0.35 : 0,
          },
        });
        return Array.from({ length: 120 }, () => {
          const { hud, telemetry } = api.stepFrameV4(w, { emitStageProjection: emitStage });
          return structuredClone({ hud, telemetry, sec: w.hero.secondaryResource, enemies: w.enemies.map(e => e.life), rng: w.rng });
        });
      };
      assert.deepEqual(run(true), run(false), `${id}-${branch} determinism`);
    }
  }
}

try {
  verify4ADualWieldAndWhirlwind();
  verify4ATParryAndDiscount();
  verify4B();
  verify4C();
  verify5A();
  verify5B();
  verify5CAndDeterminism();
  console.log('PASS: R07 warrior & paladin 6 masteries x 2 branches (12 routes) kernel matrix');
} finally {
  cleanup();
}
