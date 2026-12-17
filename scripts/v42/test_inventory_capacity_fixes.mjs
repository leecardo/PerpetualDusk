import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { rangerBuild, makeEquipment } from './equipmentFixFixtures.mjs';
const bundle = await build({stdin:{contents:`export * from './src/core-sim/v4/index.ts';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',write:false});
const mod = {exports:{}}; new Function('module','exports',bundle.outputFiles[0].text)(mod,mod.exports);
const m = mod.exports;
const fresh = () => m.createFreshPioneerSessionV41({accountId:'capacity',domain:'normal',slotId:'slot',heroName:'test',build:rangerBuild});
const bag = n => Array.from({length:n},(_,i)=>makeEquipment(m,'light_boot',`filler-${i}`));
const ids = s => [...s.inventory,...(s.stash ?? []),...Object.values(s.equippedBySlot),...Object.values(s.mercEquippedBySlot)].filter(Boolean).map(x=>x.itemUid).sort();
async function equip(s, intent, expectedLength) {
  const before = ids(s);
  const live = new m.V41LiveSession({initialSession:s,catalog:m.FORMAL_CATALOG_V41});
  const result = await live.commitIntent({...intent,expectedRev:0});
  assert.equal(result.ok,true,`${JSON.stringify(intent)}: ${result.errorCode}`);
  const after = live.getSession();
  assert.deepEqual(ids(after),before,'all items retained exactly once');
  const container = s.inventory.some(x=>x.itemUid===intent.itemUid) ? after.inventory : after.stash;
  assert.equal(container.length,expectedLength);
}
for (const size of [48,51]) {
  for (const smartSwap of [false,true]) for (const replacement of [false,true]) {
    const s = {...fresh(),inventory:[makeEquipment(m,'bow','candidate'),...bag(size-1)],equippedBySlot:replacement?{mainHand:makeEquipment(m,'bow','old')}: {}};
    await equip(s,{kind:'equip_hero_item',itemUid:'candidate',targetSlot:'mainHand',smartSwap},size-(replacement?0:1));
  }
  for (const replacement of [false,true]) {
    const s = {...fresh(),inventory:[makeEquipment(m,'one_hand_sword','candidate'),...bag(size-1)],mercEquippedBySlot:replacement?{mercWeapon:makeEquipment(m,'one_hand_sword','old')}: {}};
    await equip(s,{kind:'equip_merc_item',itemUid:'candidate',targetSlot:'mercWeapon'},size-(replacement?0:1));
  }
  const s = {...fresh(),inventory:[makeEquipment(m,'two_hand_sword','candidate'),...bag(size-1)],equippedBySlot:{mainHand:makeEquipment(m,'one_hand_sword','old'),offHand:makeEquipment(m,'light_shield','shield')}};
  const live = new m.V41LiveSession({initialSession:s,catalog:m.FORMAL_CATALOG_V41});
  const result = await live.commitIntent({kind:'equip_hero_item',itemUid:'candidate',targetSlot:'mainHand',smartSwap:true,expectedRev:0});
  assert.equal(result.errorCode,'BAG_CAPACITY_FULL','cannot grow a full/overfull bag by displacing two items');
  assert.deepEqual(ids(live.getSession()),ids(s));
}
for (const size of [500,503]) {
  const s = {...fresh(),stash:[makeEquipment(m,'bow','candidate'),...bag(size-1)],equippedBySlot:{mainHand:makeEquipment(m,'bow','old')}};
  await equip(s,{kind:'equip_hero_item',itemUid:'candidate',targetSlot:'mainHand',smartSwap:true},size);
  const bad = {...s,stash:[makeEquipment(m,'two_hand_sword','candidate'),...bag(size-1)],equippedBySlot:{mainHand:makeEquipment(m,'one_hand_sword','old'),offHand:makeEquipment(m,'light_shield','shield')}};
  const live = new m.V41LiveSession({initialSession:bad,catalog:m.FORMAL_CATALOG_V41});
  assert.equal((await live.commitIntent({kind:'equip_hero_item',itemUid:'candidate',targetSlot:'mainHand',smartSwap:true,expectedRev:0})).errorCode,'STASH_CAPACITY_FULL');
  assert.deepEqual(ids(live.getSession()),ids(bad));
}
console.log('PASS: full/overfull bag and stash swaps, hero/manual/smart/merc, growth rejection and item conservation');
