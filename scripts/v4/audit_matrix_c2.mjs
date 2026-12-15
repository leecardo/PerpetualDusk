#!/usr/bin/env node
/**
 * PerpetualDusk V4 · Phase 4 Matrix Shard c2 (c2_necromancer: 32 dual + 2 expertise = 34 cards)
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { executeAndAssertClassShard } from './_matrixShardHelper.mjs';

export function runShardC2() {
  return executeAndAssertClassShard('c2_necromancer', 32, 2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rep = runShardC2();
  console.log(`[V4 Matrix Shard c2 PASSED] ${rep.passedCount}/${rep.totalCards} cards passed (dual=${rep.dualClassCards}, exp=${rep.expertiseCards}).`);
}
