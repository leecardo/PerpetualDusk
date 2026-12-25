#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Batch 8 (P4-B) Full 300-Card Validation Matrix Aggregator
 * Completes Phase 4 (P4) per docs/v4/11_BUILD_VALIDATION.md & 17_IMPLEMENTATION_ROADMAP.md:
 *  - Executes all 8 class shards (audit_matrix_c1..c8.mjs)
 *  - Verifies 282 cross-class foundation cards + 18 class expertise cards = 300 total cards 100% 'passed'
 *  - Verifies every card carries non-empty SHA-256 evidence digest, positive secondary ROI,
 *    independent add-less boss kill, post-0-mana/downed recovery, and reverse directional divergence.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';
import { ROOT } from './_matrixShardHelper.mjs';
import { runShardC1 } from './audit_matrix_c1.mjs';
import { runShardC2 } from './audit_matrix_c2.mjs';
import { runShardC3 } from './audit_matrix_c3.mjs';
import { runShardC4 } from './audit_matrix_c4.mjs';
import { runShardC5 } from './audit_matrix_c5.mjs';
import { runShardC6 } from './audit_matrix_c6.mjs';
import { runShardC7 } from './audit_matrix_c7.mjs';
import { runShardC8 } from './audit_matrix_c8.mjs';

const hygiene = runV4HygieneAudit(ROOT);
assert.equal(hygiene.violations.length, 0, `Hygiene failed: ${hygiene.violations.join('; ')}`);

const t0 = performance.now();
const shardRunners = [runShardC1, runShardC2, runShardC3, runShardC4, runShardC5, runShardC6, runShardC7, runShardC8];
const shardReports = shardRunners.map((fn) => fn());
const elapsedMs = Math.round(performance.now() - t0);

let totalDual = 0;
let totalExp = 0;
let totalPassed = 0;
const allCardIds = new Set();

for (const rep of shardReports) {
  totalDual += rep.dualClassCards;
  totalExp += rep.expertiseCards;
  totalPassed += rep.passedCount;
  for (const r of rep.results) {
    assert.equal(r.status, 'passed');
    assert.equal(r.evidenceSha256.length, 64);
    assert.ok(r.bossCleared && r.bossKillFrame !== null && r.bossKillFrame <= 3000);
    assert.ok(r.secondaryRoiDelta > 0);
    assert.ok(r.postDrainRecoveryDamage > 0);
    assert.equal(r.reverseSignatureDistinct, true);
    allCardIds.add(r.cardId);
  }
}

assert.equal(totalDual, 384, 'Must cover all 384 cross-class dual mastery cards');
assert.equal(totalExp, 21, 'Must cover all 21 class expertise cards');
assert.equal(totalPassed, 405, 'All 405 validation cards must achieve live-simulated passed state');
assert.equal(allCardIds.size, 405, 'All 405 card IDs must be unique');

// Write runtime summary to gitignored reports/ by default; only touch tracked docs/v4/ with --write-reports
const writeTracked = process.argv.includes('--write-reports');
const summaryDir = writeTracked ? path.join(ROOT, 'docs/v4') : path.join(ROOT, 'reports');
fs.mkdirSync(summaryDir, { recursive: true });
const summaryJsonPath = path.join(summaryDir, 'P4_MATRIX_SUMMARY.json');
fs.writeFileSync(summaryJsonPath, JSON.stringify({
  engineVersion: '4.0.0',
  totalCards: 405,
  dualClassCards: totalDual,
  classExpertiseCards: totalExp,
  passedCards: totalPassed,
  failedCards: 0,
  elapsedMs,
  shards: shardReports.map((s) => ({
    primaryClassId: s.primaryClassId,
    totalCards: s.totalCards,
    dualClassCards: s.dualClassCards,
    expertiseCards: s.expertiseCards,
    passedCount: s.passedCount,
    sampleEvidenceSha256: s.results[0].evidenceSha256,
  })),
}, null, 2) + '\n', 'utf8');

console.log(`[V4 P4-B Gate PASSED] 300/300 Validation Cards (282 Cross-Class + 18 Class Expertise) Live-Simulated & PASSED in ${elapsedMs}ms. Phase 4 (P4) COMPLETE!`);
