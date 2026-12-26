import assert from 'node:assert/strict';
import { loadBalanceCoreModule, createScenarioFixture } from '../v41/balance_sim_core.mjs';

const m = await loadBalanceCoreModule();
const sb = m.RealStageBridge;
for (const mastery of ['necrotic_artifice', 'holy_crusader', 'shadow_assassin']) {
  for (const fc of [false, true]) {
    assert.equal(sb.resolveUnitAssetKey({ kind: 'sorc', mastery, doctrine: 'C' }, fc), mastery);
  }
}
assert.equal(sb.isHeroMeleeVanguard('shadow_assassin', { doctrine: 'C' }), false);
assert.equal(sb.isHeroMeleeVanguard('shadow_assassin', { doctrine: 'B' }), true);

const fixture = () => createScenarioFixture(m, { pm: m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '1A'), branch: 'L', tier: 'rare', mode: 'waves', seed: 1 });
const grantedTrigger = { effectId: 'probe', hook: 'on_effective_hit', allowedBases: [], personalIcdFrames: 10,
  independentManaCost: 0, baseChance: 1, damageScalar: 100, element: 'light' };
function damage(hook, inc, prefix = 'hero') {
  const { w } = fixture();
  const e = w.enemies[0], before = e.life;
  w.hero.globalIncByElement = Array(6).fill(inc);
  w.triggers = [{ ...grantedTrigger, hook, triggerId: `${prefix}:probe`, ownerId: 'hero', sourceSlotOrder: 1, maxDepth: 1 }];
  if (hook === 'on_effective_hit') {
    m.drainTriggerQueueV4(w, [{ frame: w.frame, eventSeq: 1, rootId: 'probe', hook, originKind: 'direct_action', baseKind: 'S', tags: [], depth: 0,
      ancestorEffectIds: [], effectiveness: 1, segmentWeight: 1, hasValidTarget: true, targetId: e.id }]);
  } else m.resolveDefenseReactionV4(w, e, hook, []);
  return before - e.life;
}
const hit = damage('on_effective_hit', 0);
assert.ok(hit > 0);
assert.equal(damage('on_effective_hit', 2), hit);
assert.ok(damage('on_effective_hit', 2, 'inheritance') > hit);
assert.ok(damage('on_block', 0) > 0);
assert.equal(damage('on_parry', 0), 0);
assert.equal(damage('on_dodge', 0), 0);

// Synthetic payloads test the compiler boundary, not catalog availability.
const session = fixture().v41.getSession();
const compile = s => m.compileLoadoutToBattleWorldV4({ ...s, catalog: m.FORMAL_CATALOG_V41 });
const base = compile(session);
for (const source of ['relic', 'merc', 'hero']) {
  const s = structuredClone(session);
  const payload = { magicFindPct: 17, grantedTrigger, allyAuraAuthorized: true };
  if (source === 'relic') s.relicSatchel.equippedRelics.push({ relicUid: 'probe', reqLevel: 1, payload });
  else {
    const item = source === 'merc' ? s.mercEquippedBySlot.mercArmor : s.equippedBySlot.mainHand;
    item.affixes.push({ affixId: 'probe', scope: 'global', reqLevel: 1, tier: 1, payload });
  }
  const result = compile(s);
  assert.equal(result.magicFindPct - base.magicFindPct, 17);
  assert.equal(result.equipmentTriggers.length - base.equipmentTriggers.length, Number(source === 'hero'));
}
console.log('M01 BUG-01..04 reproduced', { hit });

function rare(id) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === id);
  return createScenarioFixture(m, { pm, branch: 'L', tier: 'rare', mode: 'waves', seed: 1 }).v41.getSession();
}
const dual = rare('6C'), before = compile(dual);
for (const hand of ['mainHand', 'offHand']) {
  const s = structuredClone(dual);
  const payload = { localEd: 0.5, localFlat: [11, 2, 0, 0, 0, 0], localIasPct: 17, localCritChance: 0.125 };
  s.equippedBySlot[hand].affixes.push({ affixId: 'probe', scope: 'local', tier: 1, reqLevel: 1, payload });
  const after = compile(s);
  const other = hand === 'mainHand' ? 'offHandCarrier' : 'mainHandCarrier';
  assert.deepEqual(after[other], before[other]);
  const a = before[`${hand}Carrier`], b = after[`${hand}Carrier`];
  for (const k of ['localEd', 'localIasPct', 'localCritChance']) assert.ok(Math.abs(b[k] - a[k] - payload[k]) < 1e-9);
  assert.deepEqual(b.localFlat, a.localFlat.map((v, i) => v + payload.localFlat[i]));
  assert.ok(Math.abs(b.effectivePhys - a.effectivePhys - a.basePhys * 0.5 - 11) < 1e-9);
  console.log(hand, a.effectivePhys, b.effectivePhys);
}
const feral = rare('8B');
for (const slot of ['mainHand', 'helm']) delete feral.equippedBySlot[slot];
const naked = compile(feral);
for (const slot of ['mainHand', 'helm']) {
  const item = rare('8B').equippedBySlot[slot];
  if (slot === 'mainHand') item.baseId = 'v41_base_04_claw_exc';
  item.affixes = [{ affixId: 'probe', scope: 'claw_body_special', tier: 1, reqLevel: 1,
    payload: { clawBodyFlat: [13, 0, 0, 0, 0, 0], clawBodyScale: 0.25 } }];
  feral.equippedBySlot[slot] = item;
  const snap = compile(feral), n = slot === 'helm' ? 2 : 1;
  console.log(slot, snap.clawBodyScale, snap.clawBodyFlat[0]);
  assert.equal(snap.clawBodyFlat[0] - naked.clawBodyFlat[0], n * 13);
  assert.ok(Math.abs(snap.clawBodyScale - naked.clawBodyScale - n * 0.25 - (slot === 'helm' ? 0.22 : 0)) < 1e-9);
}
