/**
 * Shared headless loader for scripts/v4/audit_matrix_c1..c8.mjs
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

let cachedV4 = null;

export function getBundledV4() {
  if (cachedV4) return cachedV4;
  let esbuild;
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild']) {
    try { esbuild = req(candidate); break; } catch {}
  }
  const res = esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'src/core-sim/v4/index.ts')],
    bundle: true,
    platform: 'neutral',
    format: 'cjs',
    write: false,
    target: 'es2022',
  });
  const mod = { exports: {} };
  vm.runInNewContext(res.outputFiles[0].text, { module: mod, exports: mod.exports }, { filename: 'v4-matrix.cjs' });
  cachedV4 = mod.exports;
  return cachedV4;
}

export function executeAndAssertClassShard(classId, expectedDual, expectedExp) {
  const v4 = getBundledV4();
  const report = v4.runClassValidationShardV4(classId);
  assert.equal(report.dualClassCards, expectedDual, `${classId} dual card count mismatch`);
  assert.equal(report.expertiseCards, expectedExp, `${classId} expertise card count mismatch`);
  if (report.failedCards.length > 0) {
    const details = report.failedCards.map((f) => `${f.cardId}: ${f.failureReason}`).join('; ');
    assert.fail(`Class shard ${classId} had ${report.failedCards.length} failed card(s): ${details}`);
  }
  assert.equal(report.passedCount, expectedDual + expectedExp);
  return report;
}
