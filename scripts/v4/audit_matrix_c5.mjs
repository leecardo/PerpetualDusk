#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Phase 4 Matrix Shard c5 (c5_paladin: 32 dual + 2 expertise = 34 cards)
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeAndAssertClassShard } from './_matrixShardHelper.mjs';

export function runShardC5() {
  return executeAndAssertClassShard('c5_paladin', 54, 3);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rep = runShardC5();
  console.log(`[V4 Matrix Shard c5 PASSED] ${rep.passedCount}/${rep.totalCards} cards passed (dual=${rep.dualClassCards}, exp=${rep.expertiseCards}).`);
}
