#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Phase 4 Matrix Shard c7 (c7_ranger: 32 dual + 2 expertise = 34 cards)
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeAndAssertClassShard } from './_matrixShardHelper.mjs';

export function runShardC7() {
  return executeAndAssertClassShard('c7_ranger', 32, 2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rep = runShardC7();
  console.log(`[V4 Matrix Shard c7 PASSED] ${rep.passedCount}/${rep.totalCards} cards passed (dual=${rep.dualClassCards}, exp=${rep.expertiseCards}).`);
}
