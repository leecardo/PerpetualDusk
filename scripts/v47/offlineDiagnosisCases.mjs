import assert from 'node:assert/strict';


async function verifyFix05DiagnosisCases(api) {
  const diagUnknown = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a3_mephisto', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 10, lastRareOrUniqueDrops: null,
  });
  assert.notEqual(diagUnknown.primaryCategory, 'rng_zero_drop');
  assert.equal(diagUnknown.cards[3].statusTagZh, '掉落未知');

  const diagRealZero = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a3_mephisto', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 5, lastRareOrUniqueDrops: 0,
  });
  assert.equal(diagRealZero.primaryCategory, 'rng_zero_drop');
  assert.equal(diagRealZero.cards[3].active, true);

  const diagPositive = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a1_andariel', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 5, lastRareOrUniqueDrops: 2,
  });
  assert.equal(diagPositive.primaryCategory, 'none');
  assert.ok(diagPositive.cards[3].detailZh.includes('净增 2'));

  const diagNonBossWp = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a1_crypt', includesFinalWave: true,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 5, lastRareOrUniqueDrops: 0,
  });
  assert.equal(diagNonBossWp.primaryCategory, 'source_non_producing');

  const diagNoFinalWave = api.evaluateOfflineFourReasonDiagnosisV47({
    qualificationStatus: 'unlocked', completedRounds: 3, reverifyCompletedWaves: 0,
    difficulty: 'hell', isWaypointTrack: true, waypointId: 'wp_a3_mephisto', includesFinalWave: false,
    isHeroFallenExpert: false, isDefeatHold: false, hasActiveRealmEncounter: false,
    isStorageFull: false, hasWriteLease: true, lastSettledWaves: 2, lastRareOrUniqueDrops: 0,
  });
  assert.equal(diagNoFinalWave.primaryCategory, 'source_non_producing');
}

export { verifyFix05DiagnosisCases };
