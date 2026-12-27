import assert from 'node:assert/strict';

/** Honest 4A alternation keeps the weaker starter sword without losing the asset. */
export function assertRejectedStarterSword(m, session) {
  assert.equal(session.inventory.length, 1);
  assert.equal(session.inventory[0].baseId, 'v41_base_01_broadsword_norm');
  assert.equal(session.equippedBySlot.mainHand.baseId, 'v41_base_02_waraxe_norm');
  assert.equal(session.equippedBySlot.offHand, undefined);
  const score = m.createEquipmentEvaluatorV41(session)(session.inventory[0]);
  assert.equal(score.wearable, true);
  assert.equal(score.bestSlot, 'offHand');
  assert.equal(score.upgrade, false);
  assert.ok(score.damageGainPct < -5 && score.damageGainPct > -6);
  assert.equal(session.inventory.length + Object.keys(session.equippedBySlot).length, 4);
  return score;
}
