import assert from 'node:assert/strict';

function run(fixture, pm, cls, primary, branch, awake, count) {
  const { c, w, sess, tick, chronicle } = fixture(70, pm.masteryId, cls, primary, branch);
  const sl = chronicle.getActiveSlot();
  if (!awake) {
    sl.charBuild.priSkills = sl.charBuild.priSkills.map(n => n / 2);
    for (const key in sl.charBuildV2?.priRanks) sl.charBuildV2.priRanks[key] = 5;
    sess.refreshShellBuild(sl);
  }
  assert.equal(Object.values(w.build.primaryPoints).reduce((a,b)=>a+b), awake ? 40 : 20);
  assert.equal(w.build.branchChoice, branch);
  w.persistentObjects.length = 0;
  c.merc.reviveTicks = 9999;
  c.enemies.splice(count); w.enemies.splice(count);
  assert.equal(w.enemies.length, count);
  w.enemies.forEach(e => e.isEliteOrBoss = count === 1);
  const hits = [], actions = [], events = [];
  const step = sess.stepLiveFrame.bind(sess);
  sess.stepLiveFrame = (emit, owner, choose) => {
    const result = step(emit, owner, c.queuedManualSkill ? choose : () => null);
    hits.push(...result.effects.hits);
    events.push(...result.stage.events);
    return result;
  };
  const id = pm.masteryId;
  const sequence = ['P','P','P','T','Q','U'];
  if (id === '3A') { w.hero.secondaryResource = 30; sequence.splice(3, 2, 'Q', 'T'); }
  if (id === '6B') sequence.unshift('P','P','P');
  if (id === '6C') sequence.splice(1, 5, 'U', 'P', 'P', 'T', 'Q');
  const keys = {P:'static_field',Q:'chain_light',T:'curse_lr',U:'light_bolt'};
  for (const slot of sequence) {
    const key = keys[slot];
    if (id === '4B' && slot === 'T') { w.hero.life = w.hero.maxLife; c.hero.hp = c.hero.maxHp; }
    c.hero.mana = 60; c.queuedManualSkill = key;
    tick();
    const a = w.activeAction;
    assert.equal(a?.slot,slot);
    const windup = a.nextHitFrame - a.startFrame;
    if (id==='4B' && slot==='Q') assert.ok(a.tags.includes('life_paid_ok') && w.hero.life < actions.at(-1).life);
    if (id==='7A' && slot==='Q') {
      assert.equal(a.projectileConfig.count,branch==='L'?5:1);
      assert.equal(a.projectileConfig.pierce,branch==='L'?1:3);
    }
    if (id==='2B' && slot==='Q') assert.equal(w.corpses.filter(c=>c.consumedByEventSeq!==null).length,Number(branch==='R'));
    for (let i=0; i<60 && (w.activeAction || w.frame<w.hero.overheatLockoutEndFrame); i++) tick();
    actions.push({slot, hand:a.activeHand, kind:a.baseKind, element:a.nativeElement, segments:a.totalSegments, windup,
      resource:w.hero.secondaryResource, shield:w.hero.shield, life:w.hero.life, shock:w.enemies[0].shockStacks,
      clones:w.hero.shadowClonesV46?.count ?? 0, hexCharge:Math.round((w.enemies[0].hexBrandsV46?.[0]?.charge??0)*100),
      objects:w.persistentObjects.map(o=>o.kind), units:w.companions.map(o=>o.role), root:a.rootId});
  }
  for(let i=0;i<30;i++) tick();
  for (const e of c.enemies) {
    const damage = hits.filter(h=>h.targetId===e.id).reduce((s,h)=>s+h.damage,0);
    assert.ok(Math.abs(e.maxHp-e.hp-damage)<1e-6, `${e.id}: ${damage} vs ${e.maxHp-e.hp}`);
  }
  assert.ok(hits.some(h=>h.damage>0));
  const sources = hits.map(h=>h.source);
  const p = actions[0], q = actions.find(a=>a.slot==='Q'), t = actions.find(a=>a.slot==='T');
  const targets = new Set(hits.filter(h=>h.rootId===q.root).map(h=>h.targetId)).size;
  const returns = events.filter(e=>e.detail==='projectile_return').length;
  assert.equal(events.filter(e=>e.kind==='action_committed').length,sequence.length);
  assert.equal(events.filter(e=>e.kind==='hit_resolved' && e.damageByElement).length,sources.filter(s=>s==='action').length);
  checkRoute(id, branch, awake, count, {p,q,t,actions,targets,returns,sources,events,w,chronicle});
  return {p,q,t,targets,returns,sources};
}

function checkRoute(id, branch, awake, count, {p,q,t,actions,targets,returns,sources,events,w,chronicle}) {
  const right = branch === 'R';
  if (id === '2C' || id === '5C' || id === '6C') {
    checkTriMasteryRouteV46(id, right, count, {q,targets,sources,events,w});
    return;
  }
  switch(id) {
    case '1A':
      assert.equal(q.shock,right ? Number(awake) : 5);
      assert.equal(targets,count); assert.ok(w.hero.manaShieldRatio>0); break;
    case '1B':
      assert.equal(p.element,right?'fire':'cold'); assert.equal(q.element,'fire');
      assert.ok(sources.includes(right?'dot':'secondary')); break;
    case '2A':
      assert.equal(q.units[0],right?'golem':'skeleton_guard'); assert.ok(sources.includes('companion')); break;
    case '2B':
      assert.ok(sources.filter(s=>s==='dot').length>=2);
      assert.ok(sources.includes('secondary')); break;
    case '3A':
      assert.equal(q.resource,right?20:95); assert.ok(Math.abs(t.resource-Math.max(0,q.resource-Math.min(58,30+1.1*w.build.primaryPoints.T)))<1e-6);
      assert.ok(sources.includes('pulse')); break;
    case '3B':
      assert.equal(q.resource,right?0:69); assert.ok(q.shield>0); break;
    case '4A':
      assert.notEqual(p.hand,actions[1].hand); assert.equal(q.segments,right?4:2); assert.equal(targets,count); break;
    case '4B':
      assert.ok(q.life>0 && p.life>50 && sources.includes('dot')); assert.ok(sources.includes('secondary')); break;
    case '4C':
      assert.equal(q.windup>5,right); assert.equal(w.hero.pos.x,w.enemies[0].x); break;
    case '5A':
      assert.ok(sources.includes('pulse')); assert.equal(q.objects.length,right?3:0); break;
    case '5B':
      assert.equal(q.kind,'B'); assert.equal(sources.includes('instant'),right); break;
    case '6A':
      assert.equal(p.objects[0],right?'mine':'sentry'); assert.equal(q.objects.length,right?0:3);
      assert.ok(sources.includes(right?'instant':'pulse')); break;
    case '6B':
      assert.equal(q.kind,'K'); assert.equal(w.hero.lastConsumedOrbs+q.resource,6);
      assert.ok(q.resource<6); assert.equal(chronicle.martialCharges,q.resource); break;
    case '7A':
      assert.ok(w.enemies[0].markedPrey); assert.ok(targets>0); break;
    case '7B':
      assert.equal(returns>0,right); break;
    case '8A':
      assert.ok(sources.includes('pulse')); assert.equal(q.objects.length,right?1:3); assert.ok(q.objects.includes('field_hit')); break;
    case '8B':
      assert.equal(q.kind,'C'); assert.equal(q.segments,right?1:4); break;
    case '8C':
      assert.equal(new Set(q.units).size,right?3:1); assert.ok(sources.includes('companion') && sources.includes('instant')); break;
    default: assert.fail(id);
  }
}

function checkTriMasteryRouteV46(id, right, count, {q,targets,sources,events,w}) {
  if (id === '2C') {
    assert.ok(sources.includes('dot'));
    assert.equal(events.some(e => e.detail === '2c_soul_shatter_poison_burst'), right);
    assert.equal(q.hexCharge, right ? 25 : 55);
    return;
  }
  if (id === '5C') {
    assert.equal(targets, count);
    assert.ok(q.shield > 0 && sources.includes('pulse'));
    assert.equal(Boolean(w.hero.allyFortitudeAuraV46), right);
    return;
  }
  assert.equal(q.clones, right ? 1 : 2);
  assert.ok(sources.includes('dot') && sources.includes('secondary'));
  assert.ok(events.some(e => e.detail === `shadow_clone_mimic:${right ? 1 : 2}`));
}

export function registerRoutes(test, mod, fixture) {
  test('B03 real incoming attacks alone trigger shield counters and recovery',()=>{
    const {c,w,chronicle}=fixture(70,'5B','c5_paladin','holy_crusader','L');
    const st = {v41_has_block_shield:true,shield_block_pct:75};
    const step = ()=>mod.stepEnemyCounterAndPotionsV4(c,chronicle,chronicle.getActiveSlot(),st,{},c.enemies,w);
    c.hero.maxHp=1000; c.hero.hp=800;
    step(); assert.equal(c.defenseEvents.length,0);
    c.enemies[0].totalF=1; c.enemies[0].atkDmg=1;
    for(let i=0;i<30;i++) {
      const hp=c.hero.hp;
      step();
      if(!c.defenseEvents.some(e=>e.detail==='on_block')) continue;
      assert.ok(c.defenseEvents.some(e=>e.detail.startsWith('shield_counter_heal:')));
      assert.ok(c.hero.hp>hp && w.enemies[0].life<100000);
      assert.equal(c.enemies[0].hp,w.enemies[0].life); return;
    }
    assert.fail('no shield reaction');
  });
  test('B03 empty charge cannot kick or spend',()=>{
    const {c,w,tick}=fixture(70,'6B','c6_assassin','shadow_assassin','R');
    c.hero.mana=60; c.queuedManualSkill='chain_light'; tick();
    assert.notEqual(w.activeAction?.slot,'Q'); assert.ok(!w.hero.lastConsumedOrbs);
  });
  for(const pm of mod.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    const [primary,cls] = Object.entries(mod.UI_KEY_TO_V4_CLASS_ID).find(([,id])=>id===pm.classId);
    for(const awake of [false,true]) for(const count of [1,3]) {
      test(`B03 ${pm.masteryId} L/R awake=${awake} targets=${count}`,()=>{
        const [l,r]=['L','R'].map(b=>run(fixture,pm,cls,primary,b,awake,count));
        assert.notDeepEqual(l,r,'indistinguishable routes');
      });
    }
  }
}
