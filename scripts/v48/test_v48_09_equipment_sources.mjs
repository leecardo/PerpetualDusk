import assert from 'node:assert/strict';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

const m = await loadBalanceCoreModule();
const catalog = m.FORMAL_CATALOG_V41;
const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '1A');
const session = createScenarioFixture(m, { pm, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 }).v41.getSession();
const compile = s => m.compileLoadoutToBattleWorldV4({ ...s, catalog });
const base = compile(session);
const affix = (payload, reqLevel = 1) => ({ affixId: 'probe', scope: 'global', tier: 1, reqLevel, payload });
const withAffix = (item, ...extras) => ({ ...item, affixes: [...item.affixes, ...extras] });
const hero = (item, slot = 'mainHand') => compile({ ...session, equippedBySlot: { ...session.equippedBySlot, [slot]: item } });
const merc = (item, slot = 'mercArmor') => compile({ ...session, mercEquippedBySlot: { ...session.mercEquippedBySlot, [slot]: item } });
const armor = session.mercEquippedBySlot.mercArmor;
const wand = session.equippedBySlot.mainHand;
const level = session.build.level;
assert.deepEqual(base.equipmentTriggers, []);

// Synthetic M01 BUG-03 probe: exercise authorization independently of catalog availability.
const grantedTrigger = { effectId: 'probe', hook: 'on_effective_hit', allowedBases: [], personalIcdFrames: 10,
  independentManaCost: 0, baseChance: 1, damageScalar: 100, element: 'light' };
const payload = { magicFindPct: 17, grantedTrigger, allyAuraAuthorized: true };
const relic = reqLevel => compile({ ...session, relicSatchel: { ...session.relicSatchel,
  equippedRelics: [{ relicUid: 'r1', reqLevel, payload }] } });
for (const [snap, source] of [
  [hero(withAffix(wand, affix(payload))), `hero:${wand.itemUid}:affix:probe`],
  [merc(withAffix(armor, affix(payload))), `hero:mercAura:mercArmor:${armor.itemUid}:affix:probe`],
  [relic(level), 'hero:satchel:r1'],
]) {
  assert.equal(snap.magicFindPct - base.magicFindPct, 17);
  assert.deepEqual(snap.equipmentTriggers.map(t => [t.triggerId, t.effectId, t.ownerId, t.maxDepth]),
    [[`${source}:probe`, 'probe', 'hero', 1]]);
}
const denied = { ...payload, allyAuraAuthorized: false, flatArmor: 19 };
const defense = merc(withAffix(armor, affix({ ...denied, allyDefenseAuraAuthorized: true })));
assert.equal(defense.liveArmor - base.liveArmor, 19);
for (const snap of [defense, relic(level + 1), merc(withAffix(armor, affix(denied))),
  merc(withAffix(armor, affix({ allyAuraAuthorized: true }), affix(denied))),
  merc(withAffix(armor, affix({ ...payload, allyAuraAuthorized: 'false' }))),
  merc(withAffix(armor, affix(payload, level + 1))), merc(withAffix(armor, affix(payload)), 'mercHelm'),
  hero(withAffix(wand, affix(payload, level + 1))), hero(withAffix(wand, affix(payload)), 'helm')]) {
  assert.deepEqual(snap.equipmentTriggers, []);
  assert.equal(snap.magicFindPct, base.magicFindPct);
}

// Formal drop: the existing mantle, including its old single-hook payload, must stay byte-for-byte intact.
const entry = m.getEndgameCatalogEntryByIdV41('v41_uniq_c1_frostfire_mantle');
const mantle = m.instantiateEquipmentDropV41({ base: catalog.getBaseById(entry.baseId), catalogEntry: entry,
  difficulty: 'nightmare', alvl: level, seq: 409, rarity: 'unique', pull: () => 0.5 });
const before = JSON.stringify([entry, mantle]);
const frost = hero(mantle, 'bodyArmor');
const frostId = frost.equipmentTriggers[0].triggerId;
assert.deepEqual(frost.equipmentTriggers.map(t => t.hook), ['on_shield_broken', 'on_block']);
for (const t of frost.equipmentTriggers) {
  assert.deepEqual([t.triggerId, t.effectId, t.allowedBases, t.baseChance, t.personalIcdFrames, t.independentManaCost, t.damageScalar],
    [frostId, 'uniq_c1_shield_frost', ['S', 'W', 'B'], 1, 125, 0, 120]);
}
assert.deepEqual(merc(mantle).equipmentTriggers, []);
assert.deepEqual(hero(mantle, 'bodyArmor').equipmentTriggers, frost.equipmentTriggers);
assert.equal(JSON.stringify([entry, mantle]), before);

// Synthetic old instance and explicit M02 grants: no new drops or catalog changes.
const saved = withAffix(mantle, affix({ grantedTrigger: { ...entry.mechanismPayload.grantedTrigger, damageScalar: 0 } }));
assert.deepEqual(hero(saved, 'bodyArmor').equipmentTriggers.map(t => t.damageScalar), [0, 0]);
const proc = gt => hero(withAffix(wand, affix({ grantedTrigger: gt }))).equipmentTriggers;
for (const [effectId, hook, element, allowedBases, baseChance, personalIcdFrames, independentManaCost, rolls] of [
  ['proc_parry_riposte', 'on_parry', 'phys', ['W'], 0.6, 18, 0, [90, 100]],
  ['proc_dodge_shadow_dart', 'on_dodge', 'poison', ['W', 'C'], 0.5, 20, 0, [60, 65, 75]],
  ['proc_kill_soul_feast', 'on_kill', 'magic', m.V4_BASE_KINDS, 0.4, 25, 0, [55, 65]],
  ['proc_catalysis_spore_bloom', 'on_ailment_catalysis', 'poison', m.V4_BASE_KINDS, 0.5, 30, 3, [80, 90]],
]) {
  const gt = { effectId, hook, element, allowedBases, baseChance, personalIcdFrames, independentManaCost, damageScalar: rolls[0] };
  for (const damageScalar of rolls) {
    const [t, ...rest] = proc({ ...gt, damageScalar });
    assert.deepEqual([t.effectId, t.hook, t.damageScalar, t.maxDepth, rest], [effectId, hook, damageScalar, 1, []]);
  }
  for (const damageScalar of [0, NaN, Infinity, undefined, rolls[0] + 1]) assert.deepEqual(proc({ ...gt, damageScalar }), []);
  for (const bad of [{ hook: 'on_block' }, { allowedBases: [] }, { baseChance: 1 }, { independentManaCost: 9 }, { personalIcdFrames: 1 }]) {
    assert.deepEqual(proc({ ...gt, ...bad }), []);
  }
}

// Same grant, multiple instances. Swap, unequip, re-equip and reopen without reviving or resetting a cooldown.
const arc = m.getAffixFamilyByIdV41('v41_aff_grant_onhit_arc').buildPayload(75);
const ring = uid => withAffix(m.createVendorBaseItemV41({ itemUid: uid, baseId: 'v41_base_30_ring_norm', itemLevel: level }), affix(arc));
const left = ring('left'), right = ring('right');
const repeated = hero(withAffix(left, affix(arc)), 'ringLeft').equipmentTriggers;
assert.equal(new Set(repeated.map(t => t.triggerId)).size, 2);
const live = new m.V41LiveSession({ catalog, initialSession: { ...session, equippedBySlot: {
  ...session.equippedBySlot, ringLeft: left, ringRight: right, bodyArmor: mantle } } });
const world = live.getLiveWorld();
const ids = w => w.triggers.filter(t => t.effectId === 'proc_arc_bolt').map(t => t.triggerId);
const [l, r] = ids(world);
assert.ok(l && r && l !== r);
world.triggerBook.personalIcdEnd[l] = world.frame + 50;
const commit = async intent => {
  const result = await live.commitIntent({ ...intent, expectedRev: live.getSession().rev });
  assert.ok(result.ok, result.errorCode);
};
await commit({ kind: 'swap_rings' });
assert.deepEqual(ids(world), [r, l]);
await commit({ kind: 'unequip_hero_slot', slot: 'ringRight' });
assert.deepEqual(ids(world), [r]);
await commit({ kind: 'equip_hero_item', targetSlot: 'ringRight', itemUid: left.itemUid });
const cold = new m.V41LiveSession({ catalog, initialSession: structuredClone(live.getSession()) }).getLiveWorld();
assert.deepEqual(ids(cold), [r, l]);
assert.equal(cold.triggerBook.personalIcdEnd[l], world.frame + 50);
assert.equal(cold.triggerBook.personalIcdEnd[r], undefined);
world.build = { ...world.build, secondaryPoints: { r: 10, t: 0, inh: 0, k: 0 }, secondary: { kind: 'dual_class',
  secondaryClassId: 'c4_bloodsworn', secondaryMasteryId: '4A', resonanceChoiceId: '4a_r_onhit', transmutationChannels: [] } };
const inheritance = { triggerId: 'inheritance:keep' };
world.triggers.push(inheritance);
for (let i = 0; i < 2; i++) m.syncEquipmentEffectsV41(world, live.getCompiledLoadout());
assert.ok(world.triggers.find(t => t.triggerId === l).baseChance > 0.35);
assert.deepEqual(world.triggers.filter(t => t.triggerId === frostId).map(t => t.baseChance), [1, 1]);
m.syncEquipmentEffectsV41(world, base);
assert.ok(world.triggers.includes(inheritance));
assert.ok(!world.triggers.some(t => t.triggerId.startsWith('hero:')));
console.log('T03: formal frost mantle, synthetic source grants, fixed M02 payloads, equipment lifecycle');
