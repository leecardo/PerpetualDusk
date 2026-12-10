import assert from 'node:assert/strict';
import {
  ALL_EIGHT_MASTERIES,
  FIFTY_SIX_KEYSTONE_MATRIX,
  auditAllThirtyCombinationsBalance,
  evaluateHolyCrusaderPrivileges,
  evaluateShadowAssassinFadeAndCombo,
  resolveAsymmetricKeystone,
} from '../src/core/asymmetric_mastery_engine.ts';

assert.equal(ALL_EIGHT_MASTERIES.length, 8);
assert.equal(Object.keys(FIFTY_SIX_KEYSTONE_MATRIX).length, 56);

for (const a of ALL_EIGHT_MASTERIES) {
  for (const b of ALL_EIGHT_MASTERIES) {
    if (a === b) {
      assert.throws(() => resolveAsymmetricKeystone(a, b));
      continue;
    }
    const ab = resolveAsymmetricKeystone(a, b);
    const ba = resolveAsymmetricKeystone(b, a);
    assert.notEqual(ab.nameZh, ba.nameZh, `${a}+${b} 与 ${b}+${a} 基石名称不得雷同`);
  }
}

{
  const pal = evaluateHolyCrusaderPrivileges({
    isPrimaryHolyCrusader: true,
    shieldAllResPct: 45,
    shieldDefense: 400,
    uncappedElemResPct: 190,
    enemyConvictionStripPct: 80,
  });
  assert.equal(pal.effectiveShieldAllRes, 68);
  assert.equal(pal.effectiveShieldDefense, 600);
  assert.equal(pal.maxResistCapPct, 85);
  assert.equal(pal.finalClampedResistPct, 85);
  assert.equal(pal.blockChancePct, 75);
  assert.equal(pal.blockRecoveryFrames, 2);
}

{
  let charges = 0;
  const sentries = 0;
  for (let hit = 1; hit <= 3; hit++) {
    const step = evaluateShadowAssassinFadeAndCombo({
      isPrimaryShadowAssassin: true,
      baseGearPhysDrPct: 42,
      uncappedElemResPct: 140,
      currentCharges: charges,
      currentSentries: sentries,
    });
    assert.equal(step.triggeredFinisher, false);
    assert.equal(step.finalClampedPhysDrPct, 60);
    assert.equal(step.curseDurationMultiplier, 0.25);
    charges = step.nextCharges;
  }
  const finisher = evaluateShadowAssassinFadeAndCombo({
    isPrimaryShadowAssassin: true,
    baseGearPhysDrPct: 42,
    uncappedElemResPct: 140,
    currentCharges: charges,
    currentSentries: sentries,
  });
  assert.equal(finisher.triggeredFinisher, true);
  assert.equal(finisher.nextCharges, 0);
  assert.equal(finisher.nextSentries, 1);
}

{
  const rows = auditAllThirtyCombinationsBalance();
  assert.equal(rows.length, 56);
  const ttks = rows.map((r) => r.standardWaveTtkSec);
  assert.ok(Math.max(...ttks) / Math.min(...ttks) < 1.55);
}

console.log('8 Masteries / 56 Asymmetric Keystones (Holy Crusader + Shadow Assassin + Balance Audit) ALL TESTS PASSED!');
