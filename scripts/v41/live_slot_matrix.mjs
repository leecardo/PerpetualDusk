import assert from 'node:assert/strict';

function registerCorpseCases(test, combatFixture) {
  test('C02 2B unavailable corpse cannot stall P fallback', () => {
    const { c, w, tick } = combatFixture(70, '2B', 'c2_necromancer', 'necrotic_artifice');
    c.hero.mana = 60;
    c.hero.absorbShield = 50; // No ward needed: normal fallback is P.
    c.queuedManualSkill = 'chain_light';
    tick();
    assert.equal(w.activeAction?.slot, 'P');
  });
  test('C02 2B L miasma needs no corpse', () => {
    const { c, w, tick } = combatFixture(70, '2B', 'c2_necromancer', 'necrotic_artifice', 'L');
    c.hero.mana = 60;
    c.queuedManualSkill = 'chain_light';
    tick();
    assert.equal(w.activeAction?.slot, 'Q');
    assert.equal(w.corpses.length, 0);
  });
}

function registerShieldCase(test, combatFixture, pm, cls, primary) {
  test('C01 entropy shield survives projection and absorbs one real counter', () => {
      const { c, w, tick } = combatFixture(70, pm.masteryId, cls, primary);
      c.hero.hp = c.hero.maxHp; c.hero.mana = 60; c.queuedManualSkill = 'chain_light'; w.hero.secondaryResource = 30;
      tick();
      assert.ok(w.hero.shield > 0); assert.equal(c.hero.absorbShield, w.hero.shield);
      const shield = w.hero.shield, hp = c.hero.hp;
      c.absorbShieldTicks = 10;
      Object.assign(c.enemies[0], { totalF: 1, atkDmg: 12 });
      for (let i = 0; i < 5 && w.hero.shield === shield; i++) tick();
      assert.ok(w.hero.shield < shield); assert.equal(c.hero.hp, hp);
      assert.equal(c.hero.absorbShield, w.hero.shield);
  });
}

function registerInheritance(test, combatFixture) {
  test('B02 same-point inheritance changes the live T, without replacing the wave', () => {
    const {c,w,tick,sess,chronicle}=combatFixture(70,'8A','c8_druid','primal_druid','L');
    const sl=chronicle.getActiveSlot();
    sl.secondaryMastery='shadow_assassin';
    Object.assign(sl.charBuild,{allocationVersion:1,secDoctrine:'B',secSkills:[0,0,10,1],secInhChoiceId:'6b_inh_boot_art'});
    const enemies=w.enemies;
    sess.refreshShellBuild(sl);
    assert.equal(w.enemies,enemies);
    assert.ok(w.keystoneConfig);
    c.hero.mana=60; c.queuedManualSkill='curse_lr'; tick();
    assert.equal(w.activeAction.skillId,'6b_inh_boot_art');
    assert.equal(w.activeAction.baseKind,'K');
    for(let i=0;i<10;i++) tick();
    assert.ok(c.enemies[0].hp<c.enemies[0].maxHp);
    sl.charBuild.secInhChoiceId='6b_inh_venom_strike';
    sess.refreshShellBuild(sl);
    assert.equal(w.build.secondaryPoints.inh,10);
    assert.equal(w.build.activeSlotReplacements.length,0);
    assert.ok(w.triggers.some(t=>t.triggerId==='inh_6b_inh_venom_strike'));
  });
}

export function registerLiveSlots(test, fresh, combatFixture) {
  registerCorpseCases(test, combatFixture);
  registerInheritance(test, combatFixture);
  const { mod } = fresh();
  const masters = mod.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;
  const keys = Object.entries(mod.HOTBAR_TO_V4_SLOT);
  assert.equal(masters.length * keys.length, 84);
  for (const pm of masters) {
    const [primary, cls] = Object.entries(mod.UI_KEY_TO_V4_CLASS_ID).find(([, id]) => id === pm.classId);
    if (pm.masteryId === '3B') registerShieldCase(test, combatFixture, pm, cls, primary);
    if (['5A', '6A', '8A'].includes(pm.masteryId)) test(`C02 ${pm.masteryId} T needs a matching object`, () => {
      const { c, w, tick } = combatFixture(70, pm.masteryId, cls, primary);
      c.hero.mana = 60; c.queuedManualSkill = 'curse_lr'; tick();
      assert.notEqual(w.activeAction?.slot, 'T');
      assert.ok(!w.cooldownEndFrames[pm.slots.T.skillId]);
    });
    for (const [key, slot] of keys) test(`C01 live ${pm.masteryId} ${slot} ${pm.slots[slot].skillId}`, () => {
      const { c, w, sess, tick, chronicle } = combatFixture(70, pm.masteryId, cls, primary);
      const shiftHammer = pm.masteryId === '5A' && slot === 'T';
      const relocate = pm.masteryId === '8A' && slot === 'T';
      const reload = pm.masteryId === '6A' && slot === 'T';
      const object = w.persistentObjects[0];
      if (shiftHammer || relocate || reload) {
        Object.assign(object, { kind: shiftHammer ? 'hammer' : relocate ? 'field_hit' : 'sentry',
          maxCountGroup: shiftHammer ? '5a_hammers' : relocate ? '8a_cataclysm_fields' : '6a_sentry', pos: { x: 99, y: 0 }, nextTickFrame: 60 });
      } else w.persistentObjects.length = 0;
      if (slot === 'Q' && ['4A', '4C', '6B', '5C'].includes(pm.masteryId)) w.hero.secondaryResource = pm.masteryId === '4A' ? 4 : 2;
      if (pm.masteryId === '4B' && slot === 'Q') {
        w.hero.life = w.hero.maxLife; c.hero.hp = c.hero.maxHp;
        w.enemies[0].ailments.push({ instanceId: 'bleed_slot_seed', element: 'phys', unamplifiedBasePerSec: 120, remainingFrames: 80, dotMultiplier: 1.25 });
      }
      c.hero.mana = 60; c.queuedManualSkill = key;
      const step = sess.stepLiveFrame.bind(sess);
      const hits = [];
      sess.stepLiveFrame = (emit, owner, choose) => {
        const before = new Map(w.enemies.map(e => [e.id, e.life]));
        const result = step(emit, owner, c.queuedManualSkill ? choose : () => null);
        if (relocate && w.frame === 1) assert.ok(result.stage.events.some(e => e.kind === 'object_repositioned'));
        hits.push(...result.effects.hits);
        for (const e of w.enemies) {
          const credited = result.effects.hits.filter(h => h.targetId === e.id).reduce((sum, h) => sum + h.damage, 0);
          assert.ok(Math.abs(before.get(e.id) - e.life - credited) < 1e-6, `frame ${w.frame}: ${before.get(e.id) - e.life} lost vs ${credited} credited`);
        }
        return result;
      };
      const needsCorpse = pm.masteryId === '2B' && slot === 'Q';
      let corpsesBeforeQ = 0;
      if (needsCorpse) {
        c.queuedManualSkill = 'curse_lr'; tick();
        corpsesBeforeQ = w.corpses.length; assert.ok(corpsesBeforeQ >= 1);
        while (w.activeAction && w.frame < 20) tick();
        c.queuedManualSkill = key;
      }
      tick();
      const act = w.activeAction;
      assert.equal(act?.skillId, pm.slots[slot].skillId);
      for (let i = 1; i < 40; i++) tick();
      assert.ok(act.currentSegment > 0);
      const loss = c.enemies.reduce((sum, e) => sum + e.maxHp - e.hp, 0);
      for (const e of c.enemies) {
        const damage = hits.filter(h => h.targetId === e.id).reduce((sum, hit) => sum + hit.damage, 0);
        assert.ok(Math.abs(damage - (e.maxHp - e.hp)) < 1e-6, `${e.id}: ${damage} vs ${e.maxHp - e.hp}`);
      }
      const direct = hits.filter(h => h.source === 'action');
      if (slot === 'P' || slot === 'Q') assert.ok(loss > 0, 'expected effective damage');
      if (needsCorpse) assert.equal(w.corpses.length, corpsesBeforeQ - 1);
      if (pm.masteryId === '2B' && slot === 'P') assert.ok(hits.some(h => h.source === 'dot'));
      if (slot === 'T' && !['3B', '4B', '4C', '8B'].includes(pm.masteryId)) {
        assert.equal(direct.length, 0, 'unexpected T hit');
        if (shiftHammer || relocate) { assert.equal(object.pos.x, w.enemies[0].x); assert.equal(object.nextTickFrame, 60); }
        if (reload) assert.ok(object.remainingCharges > 8);
        if (pm.masteryId === '6B') assert.ok(c.shadowFadeTicks > 0);
        if (pm.masteryId.startsWith('7')) assert.ok(c.enemies[0].huntersMarkTicks > 0);
        if (pm.masteryId === '5B') assert.ok(c.consecrationTicks > 0);
      }
      if (slot === 'U') {
        assert.equal(direct.length, 0, 'unexpected U hit');
        assert.ok(w.cooldownEndFrames[act.skillId] > w.frame || pm.masteryId === '5C');
        if (pm.masteryId === '3A') assert.ok(hits.some(h => h.source === 'pulse'));
        if (pm.masteryId === '6B') assert.ok(c.qiCycleTicks > 0 && c.hero.absorbShield > 0);
        if (pm.masteryId === '3B') assert.ok(c.gravityWardTicks > 0);
        if (pm.masteryId.startsWith('1')) assert.ok(c.stormShieldTicks > 0);
        if (/^[248]/.test(pm.masteryId)) assert.ok(c.hero.absorbShield > 0);
        if (pm.masteryId.startsWith('5')) assert.ok(c.holyShieldBuffTicks > 0);
        if (pm.masteryId === '6A') assert.equal(chronicle.trapOverloadCharges, 1);
        if (pm.masteryId.startsWith('7')) assert.equal(c.rangerPoiseStacks, 1);
      }
    });
  }
}
