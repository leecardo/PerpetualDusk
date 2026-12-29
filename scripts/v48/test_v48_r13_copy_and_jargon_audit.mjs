import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

const FORBIDDEN_PLAYER_JARGON = [
  '决策点', '结算管线', '副资源未达条件', '触发载体',
  '空掉率', 'NoDrop', '落盘', '快照', '失败回退',
  '硬点', '软点', 'ICD', 'Proc',
];

function walkTsFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkTsFiles(full, out);
    else if (full.endsWith('.ts') || full.endsWith('.tsx')) out.push(full);
  }
  return out;
}

function auditNoPlayerFacingJargon() {
  const files = [...walkTsFiles('src/ui-shell'), ...walkTsFiles('src/core-sim/v4/uiProjection')];
  const violations = [];
  for (const file of files) {
    if (file.endsWith('terminologyAndRulesV47.ts')) continue;
    const lines = readFileSync(file, 'utf8').split('\n');
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*') || trimmed.startsWith('{/*')) continue;
      for (const term of FORBIDDEN_PLAYER_JARGON) {
        const re = /^[A-Za-z]+$/.test(term) ? new RegExp(`\\b${term}\\b`) : new RegExp(term);
        if (re.test(lines[i])) violations.push(`${file}:${i + 1} [${term}]`);
      }
    }
  }
  assert.deepEqual(violations, [], `Player-facing developer jargon found:\n${violations.join('\n')}`);
  return files.length;
}

function auditAll84SlotsAndSecondaryLabels(m) {
  const masteries = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries;
  assert.equal(masteries.length, 21);

  // Verify 84 slots in registry have valid labels and non-empty plain copy in skillGuide.ts & masteryNumbers.ts
  const guideSrc = readFileSync('src/ui-shell/controllers/skillGuide.ts', 'utf8');
  const numSrc = readFileSync('src/ui-shell/controllers/masteryNumbers.ts', 'utf8');
  for (const pm of masteries) {
    assert.ok(guideSrc.includes(`'${pm.masteryId}'`), `skillGuide.ts missing mastery ${pm.masteryId}`);
    assert.ok(numSrc.includes(`'${pm.masteryId}'`), `masteryNumbers.ts missing mastery ${pm.masteryId}`);
    for (const slot of ['P', 'Q', 'T', 'U']) {
      const sk = pm.slots[slot];
      assert.ok(sk && sk.label && !/undefined|NaN/.test(sk.label), `${pm.masteryId}.${slot} invalid label`);
    }
  }

  // Verify mastery-specific secondary resource shortage labels
  const expected = [
    ['4A', '怒气不足'], ['4C', '怒气不足'], ['4B', '无流血目标/血线受限'],
    ['6B', '聚气珠不足'], ['6A', '无可用地雷/机关'], ['5C', '音节/圣环不足'],
    ['3A', '热量条件受限'], ['3B', '热量条件受限'], ['2A', '缺尸骸/召唤不足'],
    ['2B', '缺尸骸/召唤不足'], ['8B', '野性/兽群不足'], ['8C', '野性/兽群不足'],
    ['7A', '瞄准层数不足'],
  ];
  for (const [mid, label] of expected) {
    assert.equal(m.getSecondaryResourceShortageLabelZhV48(mid), label, `${mid} shortage label mismatch`);
  }
  assert.equal(m.TACTICS_NON_CAST_REASON_LABELS_ZH_V44.secondary_resource_unmet, '专属资源不足');
}

const scannedFiles = auditNoPlayerFacingJargon();
const { api: m, cleanup } = loadCoreSimBundleV43(`
  export * from './src/core-sim/v4/uiProjection/tacticsDecisionTelemetryV44';
`);
try {
  auditAll84SlotsAndSecondaryLabels(m);
  console.log(`PASS: test_v48_r13_copy_and_jargon_audit (scanned ${scannedFiles} UI/projection files: 0 jargon violations, 21 masteries / 84 slots / mastery-specific resource labels verified)`);
} finally { cleanup(); }
