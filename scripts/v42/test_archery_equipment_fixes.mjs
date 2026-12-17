import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { rangerBuild, makeEquipment } from './equipmentFixFixtures.mjs';
const result = await build({ stdin: { contents: `export * from './src/core-sim/v4/index.ts';`, resolveDir: process.cwd() }, bundle:true,platform:'node',format:'cjs',write:false });
const mod = { exports:{} }; new Function('module','exports',result.outputFiles[0].text)(mod,mod.exports);
const m = mod.exports, catalog = m.FORMAL_CATALOG_V41;
const initial = m.createFreshPioneerSessionV41({accountId:'archery',domain:'normal',slotId:'slot',heroName:'test',build:rangerBuild});
const bow = makeEquipment(m,'bow'), sword = makeEquipment(m,'two_hand_sword');
const session = { ...initial,equippedBySlot:{mainHand:bow},inventory:[sword] };
const snapshot = s => m.compileLoadoutToBattleWorldV4({...s,catalog});
const compile = s => {const snap=snapshot(s);return m.compileBuildV4({build:s.build,loadout:snap.compilerLoadout,softSkills:snap.softSkills,hasCompanionOrMercenaryConfigured:true});};
assert.equal(compile(session).readiness,'runnable');
for (const branchChoice of ['L','R']) {
  const bad = {...session,build:{...rangerBuild,branchChoice},equippedBySlot:{mainHand:sword}};
  const plan = compile(bad);
  assert.equal(plan.readiness,'incomplete');
  for (const slot of ['P','Q','T','U']) assert.ok(plan.diagnostics.some(d=>d.code==='MISSING_BOW_OR_CROSSBOW' && d.slotOrField===slot));
  assert.equal(m.measureLoadoutBenefitV41(bad,snapshot(bad)).damagePerSecond,0);
}
for (const category of ['bow','heavy_crossbow','hand_crossbow']) {
  const legal = {...session,equippedBySlot:{mainHand:makeEquipment(m,category)}};
  assert.equal(compile(legal).readiness,'runnable',category);
}
const evaluation = m.createEquipmentEvaluatorV41(session)(sword);
assert.equal(evaluation.wearable,true,'Do not class-lock legal equipment');
assert.equal(evaluation.upgrade,false,'A stronger sword cannot replace the build-required bow');
const shield = makeEquipment(m,'tower_shield');
shield.affixes=[{affixId:'test',scope:'global',tier:1,reqLevel:1,payload:{flatMaxLife:999999}}];
assert.equal(m.createEquipmentEvaluatorV41(session)(shield).upgrade,false,'Offhand must not indirectly displace the bow');
const quiver = makeEquipment(m,'quiver');
assert.equal(compile({...session,equippedBySlot:{mainHand:bow,offHand:quiver}}).readiness,'runnable');
const world = loadout => m.createInitialBattleWorldV4({build:rangerBuild,equipmentLoadout:loadout,rng:m.createRngStreamsV4(123),enemies:[{
  id:'dummy',x:3,y:0,life:1e9,maxLife:1e9,resistances:[0,0,0,0,0,0],ailments:[],deathSettled:false,
}]});
for (const branchChoice of ['L','R']) {
  for (const slot of ['P','Q','T','U']) {
    const w = world(snapshot({...session,equippedBySlot:{mainHand:sword}}).compilerLoadout);
    w.build={...rangerBuild,branchChoice}; w.hero.manaRegenPerSec=0;
    const mana=w.hero.mana;
    m.stepFrameV4(w,{choose:()=>({slot,multiplier:1})});
    assert.equal(w.activeAction,null,`${slot}: cannot start action`);
    assert.equal(w.projectiles.length,0,`${slot}: cannot spawn arrows`);
    assert.equal(w.hero.mana,mana,`${slot}: cannot pay mana`);
    assert.equal(w.totalManaDemanded,0,`${slot}: no resource demand`);
    assert.equal(w.hero.secondaryResource,0,`${slot}: no aim gain`);
    assert.deepEqual(w.cooldownEndFrames,{},`${slot}: no cooldown`);
  }
}
for (const category of ['bow','heavy_crossbow','hand_crossbow']) {
  const w=world(snapshot({...session,equippedBySlot:{mainHand:makeEquipment(m,category)}}).compilerLoadout);
  m.stepFrameV4(w,{choose:()=>({slot:'P',multiplier:1})});
  assert.ok(w.activeAction || w.projectiles.length,`${category}: live archery works`);
}
const defaultBad=world(snapshot({...session,equippedBySlot:{mainHand:sword}}).compilerLoadout);
for(let i=0;i<100;i++)m.stepFrameV4(defaultBad);
assert.equal(defaultBad.enemies[0].life,1e9,'Default tactics/fallback cannot bypass weapon qualification');
const updated=world(snapshot(session).compilerLoadout);
m.syncEquipmentEffectsV41(updated,snapshot({...session,equippedBySlot:{mainHand:sword}}));
assert.equal(updated.equipmentLoadout.mainHand.category,'two_hand_sword');
m.stepFrameV4(updated,{choose:()=>({slot:'P',multiplier:1})});
assert.equal(updated.activeAction,null,'Equipment sync immediately changes action qualification');
console.log('PASS: both archery branches; all four slots; legal bows/crossbows; no costs, cooldowns or arrows with wrong gear; direct/indirect autoequip protection');
