#!/usr/bin/env node
/**
 * PerpetualDusk V4 / V4.6 · Phase 0 (P0) Gate Verification Suite
 * Verifies:
 *  1. Anti-Mega-Code-Block Hygiene Gate (all V4 files pass + synthetic fault detection)
 *  2. Static Registry Completeness (8 classes, 21 primary, 42 branches, 21 awakenings,
 *     21 secondary, 8 expertises, 56 directed pairs, 384 + 21 = 405 validation cards,
 *     Normal Act 1-5 deterministic acquisition nodes)
 *  3. SchemaValidator precision (duplicate IDs, dangling refs, 2-hop A->B->C transmutation,
 *     same-class dual-classing, negative cooldowns, NaN/Infinity, 65/35 point cap errors)
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { auditSourceText, runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const req = createRequire(import.meta.url);

function loadEsbuild() {
  for (const candidate of ['esbuild', '/opt/react-compiler/node_modules/esbuild']) {
    try {
      return req(candidate);
    } catch {}
  }
  throw new Error('esbuild not available');
}

function loadV4CoreBundle() {
  const esbuild = loadEsbuild();
  const res = esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'src/core-sim/v4/index.ts')],
    bundle: true,
    platform: 'neutral',
    format: 'cjs',
    write: false,
    target: 'es2022',
  });
  const code = res.outputFiles[0].text;
  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    Object,
    Array,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Number,
    Math,
    String,
    Boolean,
    JSON,
  };
  vm.runInNewContext(code, sandbox, { filename: 'v4-core-p0.cjs' });
  return mod.exports;
}

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function testHygieneGate() {
  const live = runV4HygieneAudit(ROOT);
  assert.equal(live.violations.length, 0, `Live V4 hygiene failed: ${live.violations.join('; ')}`);
  assert.ok(live.checkedFiles >= 25, `Expected >= 25 sharded V4 files, got ${live.checkedFiles}`);
  for (const rep of live.reports) {
    if (rep.relPath.startsWith('src/core-sim/v4/masteries/')) {
      assert.ok(rep.lines <= 400, `Registry shard ${rep.relPath} exceeded 400-line P0 target (${rep.lines})`);
    }
  }

  const bigFile = Array.from({ length: 605 }, (_, i) => `export const x${i} = ${i};`).join('\n');
  assert.ok(auditSourceText(bigFile, 'synthetic/big.ts').violations.some((v) => v.includes('605 lines')));

  const longFn = ['export function mega() {', ...Array.from({ length: 92 }, (_, i) => `  const a${i} = ${i};`), '}'].join('\n');
  assert.ok(auditSourceText(longFn, 'synthetic/fn.ts').violations.some((v) => v.includes('mega')));

  const bigSwitch = [
    'export function sw(x) { switch (x) {',
    ...Array.from({ length: 21 }, (_, i) => `  case ${i}: return ${i};`),
    '} }',
  ].join('\n');
  assert.ok(auditSourceText(bigSwitch, 'synthetic/sw.ts').violations.some((v) => v.includes('21 branches')));

  const deepNest = 'export function d(a,b,c,e,f){ if(a){ if(b){ if(c){ if(e){ if(f){ return 1; } } } } } return 0; }';
  assert.ok(auditSourceText(deepNest, 'synthetic/nest.ts').violations.some((v) => v.includes('nesting depth 5')));

  const domLeak = 'export const t = () => Date.now() + Math.random() + window.innerWidth;';
  const domRep = auditSourceText(domLeak, 'src/core-sim/v4/leak.ts', { enforceZeroDom: true });
  assert.equal(domRep.violations.length, 3);

  const lpAndLegacy = 'import { x } from "../v3/index.js"; export const legendaryPotential = 4;';
  const lpRep = auditSourceText(lpAndLegacy, 'src/core-sim/v4/bad.ts', { enforceZeroLpAndLegacy: true });
  assert.equal(lpRep.violations.length, 2);
}

function testRegistryCompleteness(v4) {
  const bundle = v4.V4_STATIC_REGISTRY_BUNDLE;
  const issues = v4.validateRegistryBundleV4(bundle);
  assert.deepEqual(clone(issues), [], `Default V4 registry has schema issues: ${JSON.stringify(issues)}`);

  assert.equal(bundle.classes.length, 8);
  assert.equal(bundle.primaryMasteries.length, 21);
  assert.equal(bundle.secondaryMasteries.length, 21);
  assert.equal(bundle.classExpertises.length, 8);
  assert.equal(bundle.dualPairs.length, 56);

  const threeMasteryClasses = bundle.classes.filter((c) => c.masteryIds.length === 3).map((c) => c.classId);
  assert.deepEqual(clone(threeMasteryClasses), ['c2_necromancer', 'c4_bloodsworn', 'c5_paladin', 'c6_assassin', 'c8_druid']);

  const branchIds = new Set();
  const awakeningIds = new Set();
  for (const pm of bundle.primaryMasteries) {
    assert.equal(pm.branches.length, 2);
    branchIds.add(pm.branches[0].branchId);
    branchIds.add(pm.branches[1].branchId);
    awakeningIds.add(pm.awakening.awakeningId);
  }
  assert.equal(branchIds.size, 42);
  assert.equal(awakeningIds.size, 21);

  const dualCards = bundle.validationCards.filter((c) => c.kind === 'dual_class');
  const expCards = bundle.validationCards.filter((c) => c.kind === 'class_expertise');
  assert.equal(dualCards.length, 384);
  assert.equal(expCards.length, 21);
  assert.equal(bundle.validationCards.length, 405);
  assert.ok(bundle.validationCards.every((c) => c.status === 'unimplemented'));

  const wolfPairs = bundle.dualPairs.filter((p) => p.variants.some((v) => v.supportsSingleWolfEntity));
  assert.deepEqual(clone(wolfPairs.map((p) => p.pairId)), ['pair_7_8']);

  const milestones = bundle.normalAcquisitionNodes.filter((n) => n.grantsMilestonePoints);
  assert.equal(milestones.length, 5);
}

function testFaultInjectionValidation(v4) {
  const base = v4.V4_STATIC_REGISTRY_BUNDLE;

  const dupBundle = clone(base);
  dupBundle.primaryMasteries.push(clone(dupBundle.primaryMasteries[0]));
  const dupIssues = v4.validateRegistryBundleV4(dupBundle);
  assert.ok(dupIssues.some((i) => i.code === 'DUPLICATE_MASTERY_ID' && i.fieldPath === 'primaryMasteries[21].masteryId'));

  const dangBundle = clone(base);
  dangBundle.validationCards[0].normalEntryNodeIds = ['N-NON-EXISTENT'];
  const dangIssues = v4.validateRegistryBundleV4(dangBundle);
  assert.ok(dangIssues.some((i) => i.code === 'DANGLING_ACQUISITION_NODE' && i.fieldPath === 'validationCards[0].normalEntryNodeIds[0]'));

  const hopBundle = clone(base);
  hopBundle.secondaryMasteries[0].transmutationChannels.push({
    channelId: 'illegal_two_hop',
    label: '非法二跳转译',
    kind: 'attribute_transmute',
    inputStat: 'flat_atk_light',
    outputStat: 'proc_chance_elem',
    xMin: 0,
    xMax: 100,
    slopePerPoint: 0.01,
  });
  const hopIssues = v4.validateRegistryBundleV4(hopBundle);
  assert.ok(hopIssues.some((i) => i.code === 'MULTI_HOP_OR_CYCLIC_TRANSMUTATION' && i.fieldPath.includes('transmutationChannels')));

  const badNumBundle = clone(base);
  badNumBundle.primaryMasteries[0].slots.T.baseCooldownFrames = -5;
  badNumBundle.primaryMasteries[0].slots.P.components[0].routeMultiplier = Number.NaN;
  const numIssues = v4.validateRegistryBundleV4(badNumBundle);
  assert.ok(numIssues.some((i) => i.code === 'NEGATIVE_VALUE' && i.fieldPath === 'primaryMasteries[0].slots.T.baseCooldownFrames'));
  assert.ok(numIssues.some((i) => i.code === 'NON_FINITE_NUMBER' && i.fieldPath === 'primaryMasteries[0].slots.P.components[0].routeMultiplier'));

  const badBuild = {
    level: 40,
    normalMilestonesCleared: 5,
    primaryClassId: 'c1_elementalist',
    primaryMasteryId: '1A',
    primaryPoints: { P: 25, Q: 25, T: 20, U: 0 },
    branchChoice: 'L',
    secondary: {
      kind: 'dual_class',
      secondaryClassId: 'c1_elementalist',
      secondaryMasteryId: '1B',
      transmutationChannels: [
        { channelId: '1a_t_mana_to_light', points: 4 },
        { channelId: '1a_t_all_to_light', points: 4 },
      ],
    },
    secondaryPoints: { r: 15, t: 8, inh: 15, k: 0 },
    allocatedAttributes: { str: 0, dex: 0, vit: 100, ene: 95 },
    activeSlotReplacements: [],
  };
  const buildIssues = v4.validateBuildSpecV4(badBuild, base);
  assert.ok(buildIssues.some((i) => i.code === 'PRIMARY_POOL_OVER_65' && i.fieldPath === 'primaryPoints'));
  assert.ok(buildIssues.some((i) => i.code === 'SECONDARY_POOL_OVER_35' && i.fieldPath === 'secondaryPoints'));
  assert.ok(buildIssues.some((i) => i.code === 'SAME_CLASS_DUAL_SPEC' && i.fieldPath === 'secondary.secondaryClassId'));
  assert.ok(buildIssues.some((i) => i.code === 'DUAL_TRANSMUTE_REQUIRES_T10' && i.fieldPath === 'secondary.transmutationChannels'));
}

const v4 = loadV4CoreBundle();
testHygieneGate();
testRegistryCompleteness(v4);
testFaultInjectionValidation(v4);
console.log('[V4 P0 Gate PASSED] Hygiene + Zero-DOM + Contracts + 8-Class Sharded Registry (405 cards) + Fault-Injection Schema Validation 100% GREEN.');
