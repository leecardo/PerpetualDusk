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

// Authorization is per payload, not per item or a truthiness check on a saved value.
const arc = m.getAffixFamilyByIdV41('v41_aff_grant_onhit_arc').buildPayload(75);
const payload = { ...arc, magicFindPct: 17, allyAuraAuthorized: true };
const relic = reqLevel => compile({ ...session, relicSatchel: { ...session.relicSatchel,
  equippedRelics: [{ relicUid: 'r1', reqLevel, payload }] } });
for (const [snap, source] of [
  [hero(withAffix(wand, affix(payload))), `hero:${wand.itemUid}:affix:probe`],
  [merc(withAffix(armor, affix(payload))), `hero:mercAura:mercArmor:${armor.itemUid}:affix:probe`],
  [relic(level), 'hero:satchel:r1'],
]) {
  assert.equal(snap.magicFindPct - base.magicFindPct, 17);
  assert.deepEqual(snap.equipmentTriggers.map(t => [t.triggerId, t.effectId, t.ownerId, t.maxDepth]),
    [[`${source}:proc_arc_bolt`, 'proc_arc_bolt', 'hero', 1]]);
}
const denied = { ...payload, allyAuraAuthorized: false, flatArmor: 19, globalIasPct: 50 };
const defense = merc(withAffix(armor, affix({ ...denied, allyDefenseAuraAuthorized: true })));
assert.equal(defense.liveArmor - base.liveArmor, 19);
assert.equal(defense.globalIasPct, base.globalIasPct);
for (const [label, snap] of [
  ['defense only', defense], ['relic level', relic(level + 1)],
  ['unauthorized', merc(withAffix(armor, affix(denied)))],
  ['sibling', merc(withAffix(armor, affix({ allyAuraAuthorized: true }), affix(denied)))],
  ['malformed', merc(withAffix(armor, affix({ ...payload, allyAuraAuthorized: 'false' })))],
  ['merc level', merc(withAffix(armor, affix(payload, level + 1)))],
  ['merc slot', merc(withAffix(armor, affix(payload)), 'mercHelm')],
  ['hero level', hero(withAffix(wand, affix(payload, level + 1)))],
  ['hero slot', hero(withAffix(wand, affix(payload)), 'helm')],
]) {
  assert.deepEqual(snap.equipmentTriggers, [], label);
  assert.equal(snap.magicFindPct, base.magicFindPct, label);
}
assert.equal(merc(withAffix(armor, affix({ ...denied, allyDefenseAuraAuthorized: 1 }))).liveArmor, base.liveArmor);

// The branch represents both hooks with a single trigger and shared personal/group ICD.
const entry = m.getEndgameCatalogEntryByIdV41('v41_uniq_c1_frostfire_mantle');
const mantle = m.instantiateEquipmentDropV41({ base: catalog.getBaseById(entry.baseId), catalogEntry: entry,
  difficulty: 'nightmare', alvl: level, seq: 409, rarity: 'unique', pull: () => 0.5 });
const before = JSON.stringify([entry, mantle]);
const frost = hero(mantle, 'bodyArmor');
const frostId = frost.equipmentTriggers[0].triggerId;
assert.equal(frost.equipmentTriggers.length, 1);
const [t] = frost.equipmentTriggers;
assert.deepEqual([t.hooks, t.allowedBases, t.baseChance, t.groupIcdId, t.personalIcdFrames, t.groupIcdFrames, t.damageScalar],
  [['on_shield_broken', 'on_block'], ['S', 'W', 'B'], 1, 'grp_shield_frost', 125, 125, 120]);
assert.deepEqual(merc(mantle).equipmentTriggers, []);
const legacy = { ...entry.mechanismPayload.grantedTrigger, damageScalar: 0 };
delete legacy.hooks;
delete legacy.groupIcdId;
delete legacy.groupIcdFrames;
const saved = withAffix(mantle, affix({ grantedTrigger: legacy }));
assert.deepEqual(hero(saved, 'bodyArmor').equipmentTriggers.map(g => [g.damageScalar, g.hooks, g.groupIcdId]),
  [[0, t.hooks, 'grp_shield_frost']]);
assert.equal(legacy.hooks, undefined);
assert.equal(JSON.stringify([entry, mantle]), before);

// Legacy grants keep the instance roll and acquire this branch's shared ICD, not a second trigger.
for (const [id, hook, frames] of [
  ['v41_uniq_c4_ragnarok_blade', 'on_parry', 15], ['v41_uniq_c6_shadowveil_garb', 'on_dodge', 20],
  ['v41_uniq_c2_shroud_of_ash', 'on_kill', 25], ['v41_uniq_c2_plague_fang', 'on_ailment_catalysis', 30],
]) {
  const { groupIcdId, groupIcdFrames, ...old } = m.getV48CatalogUpgradeEntry(id).grantedTrigger;
  assert.equal(groupIcdFrames, frames);
  const grant = { ...old, damageScalar: 73 };
  const restored = hero(withAffix(wand, affix({ grantedTrigger: grant }))).equipmentTriggers;
  assert.deepEqual(restored.map(g => [g.effectId, g.hook, g.damageScalar, g.groupIcdId, g.groupIcdFrames]),
    [[old.effectId, hook, 73, groupIcdId, frames]]);
  assert.equal(grant.groupIcdId, undefined);
}

// Swapping two copies must preserve each item's ICD through re-equip and reload.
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
assert.deepEqual(world.triggers.filter(t => t.triggerId === frostId).map(t => t.baseChance), [1]);
m.syncEquipmentEffectsV41(world, base);
assert.ok(world.triggers.includes(inheritance));
assert.ok(!world.triggers.some(t => t.triggerId.startsWith('hero:')));
console.log('T03: per-payload grants, wear constraints, legacy mantle and live swap ICD passed');
