#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Phase 4 Matrix Shard c3 (c3_astromancer: 32 dual + 2 expertise = 34 cards)
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeAndAssertClassShard } from './_matrixShardHelper.mjs';

export function runShardC3() {
  return executeAndAssertClassShard('c3_astromancer', 38, 2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rep = runShardC3();
  console.log(`[V4 Matrix Shard c3 PASSED] ${rep.passedCount}/${rep.totalCards} cards passed (dual=${rep.dualClassCards}, exp=${rep.expertiseCards}).`);
}
