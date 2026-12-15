#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Phase 4 Matrix Shard c4 (c4_bloodsworn: 45 dual + 3 expertise = 48 cards)
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeAndAssertClassShard } from './_matrixShardHelper.mjs';

export function runShardC4() {
  return executeAndAssertClassShard('c4_bloodsworn', 45, 3);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rep = runShardC4();
  console.log(`[V4 Matrix Shard c4 PASSED] ${rep.passedCount}/${rep.totalCards} cards passed (dual=${rep.dualClassCards}, exp=${rep.expertiseCards}).`);
}
