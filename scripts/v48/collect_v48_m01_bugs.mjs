import assert from 'node:assert/strict';
import { loadBalanceCoreModule, createScenarioFixture } from '../v41/balance_sim_core.mjs';
import { runBug05Probes } from './bug05Probes.mjs';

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
const bug05 = runBug05Probes(m);
console.log('M01 BUG-01..05 reproduced', { hit, bug05 });
