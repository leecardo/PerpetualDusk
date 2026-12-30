#!/usr/bin/env node
/**
 * PerpetualDusk V4.1 · Single-Active-Tab Lease & Safe Takeover Acceptance Suite (A-Lite)
 * Runs M0 baseline + TL-01..TL-14 deterministic verification (`npm run test:v41-tab-lease`).
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildMultiHeroFixtureSpecs,
  createDeterministicBroadcastHub,
  createDeterministicLockManager,
  createInstrumentedStorageHub,
  createTestStashEquipmentV41,
} from './tab_lease_test_fixtures.mjs';
import {
  runTL01TwoTabsAndThirdColdStart,
  runTL02EmptySecondHeroExpertAndReadFailure,
  runTL03RevokedAndStandbyWriteDenial,
  runTL04OrderedDrainAndDelayedTx,
  runTL05AndTL06FailureBranchesAndSplitCrash,
  runTL07RoundTripMultiHeroAndCrossDomainStash,
} from './tab_lease_scenarios_a.mjs';
import {
  runTL08RaceDuplicateDropAndRequesterClose,
  runTL09ExpertSafetyPrecheck,
  runTL10PlatformDegradationMatrix,
  runTL11FrozenTabVsCrashRecovery,
  runTL12OfflineAccrualAndNoDoubleClaim,
  runTL13ReloadBfcacheAndNoDuplicateClocks,
  runTL14HandoffSummaryMismatchAndCorruptGuard,
} from './tab_lease_scenarios_b.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildTabLeaseBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v41-tab-lease-'));
  const entryTs = path.join(tmpDir, 'entry.ts');
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  const outMjs = path.join(tmpDir, 'bundle.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  fs.writeFileSync(
    entryTs,
    [
      `export * as StorageLayer from ${JSON.stringify(path.join(ROOT, 'src/storage-adapter/index.ts'))};`,
      `export * as CoreSim from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export * as UiShell from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/index.ts'))};`,
      `export * as V41Sanctuary from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/v41SanctuaryController.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  execFileSync(
    path.join(ROOT, 'node_modules/.bin/esbuild'),
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outMjs}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
      '--alias:dompurify=./scripts/v41/mini_dom_purify_stub.mjs',
    ],
    { cwd: ROOT, stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

async function runM0BaselineAudit(mod) {
  const events = [];
  const storageHub = createInstrumentedStorageHub(events);
  const locks = createDeterministicLockManager(events);
  const bcHub = createDeterministicBroadcastHub(events);
  const specs = buildMultiHeroFixtureSpecs();
  const { StorageLayer, CoreSim } = mod;

  const v4Idb = new StorageLayer.IndexedDbV4StorageAdapter(storageHub.createV4Backend('m0'));
  const hostAdapter = StorageLayer.createV4BackedPlatformStorageAdapter(v4Idb, { accountId: 'local_pioneer' });
  const v41Idb = new StorageLayer.IndexedDbV41StorageAdapter(storageHub.createV41Backend('m0'));

  const initRes = await CoreSim.ChronicleRuntime.init(hostAdapter);
  assert.equal(initRes.ok, true);
  assert.equal(initRes.status, 'CONFIRMED_EMPTY');
  const h1 = CoreSim.ChronicleRuntime.createNewCharacterSlot(
    specs.normalHero1.heroName, specs.normalHero1.realm, specs.normalHero1.primaryMastery, specs.normalHero1.secondaryMastery,
  );
  const h2 = CoreSim.ChronicleRuntime.createNewCharacterSlot(
    specs.normalHero2.heroName, specs.normalHero2.realm, specs.normalHero2.primaryMastery, specs.normalHero2.secondaryMastery,
  );
  const hc1 = CoreSim.ChronicleRuntime.createNewCharacterSlot(
    specs.expertHero1.heroName, specs.expertHero1.realm, specs.expertHero1.primaryMastery, specs.expertHero1.secondaryMastery,
  );
  assert.ok(h1 && h2 && hc1);
  assert.equal(await CoreSim.ChronicleRuntime.flushToIdb(true), true);

  const coord = { accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1' };
  const seeded = {
    ...CoreSim.createFreshPioneerSessionV41({
      accountId: 'local_pioneer', domain: 'normal', slotId: 'v41_normal_slot_1', heroName: specs.normalHero1.heroName,
      build: {
        level: 1, normalMilestonesCleared: 0, primaryClassId: specs.normalHero1.primaryClassId,
        primaryMasteryId: specs.normalHero1.v41MasteryId, primaryPoints: { P: 0, Q: 0, T: 0, U: 0 },
        branchChoice: 'none', secondary: { kind: 'none', transmutationChannels: [] },
        secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 0, dex: 0, vit: 0, ene: 0 },
        activeSlotReplacements: [],
      },
    }),
    stash: [createTestStashEquipmentV41('m0_shared_1')],
    itemSequence: 10,
  };
  assert.equal((await v41Idb.commitSlotCas(coord, CoreSim.toEnvelopeDraftV41(seeded, 1), { expectedRev: 0 })).status, 'COMMITTED');
  assert.equal((await v41Idb.commitSlotCas(coord, CoreSim.toEnvelopeDraftV41(seeded, 2), { expectedRev: 0 })).status, 'STALE_REV');
  storageHub.recordBusinessRejection();

  const paused = storageHub.pauseNextWrite('v41');
  const aborted = v41Idb.commitSlotCas(coord, CoreSim.toEnvelopeDraftV41(seeded, 2), { expectedRev: 1 })
    .then(() => 'OK', (err) => `ABORT:${err.message}`);
  await paused.started;
  paused.abort(new Error('M0_ABORT'));
  assert.match(await aborted, /^ABORT:M0_ABORT/);

  const memHost = StorageLayer.createV4BackedPlatformStorageAdapter(new StorageLayer.MemoryV4StorageAdapter(), { accountId: 'local_pioneer' });
  assert.equal(memHost.kind, 'memory');
  assert.equal(memHost.isPersistentBackend, false);
  storageHub.recordMemoryOnlyWrite();

  const chA = bcHub.createFactoryForTab('m0a')('pd:v41:tab_bus:local_pioneer');
  const chB = bcHub.createFactoryForTab('m0b')('pd:v41:tab_bus:local_pioneer');
  chA.close();
  chB.close();
  assert.equal(locks.isHeld('pd:v41:save:local_pioneer'), false);
}

function makeDummyEl() {
  const attrs = new Map();
  const classes = new Set();
  const el = {
    textContent: '',
    innerHTML: '',
    value: '',
    checked: false,
    disabled: false,
    title: '',
    className: '',
    style: { setProperty() {} },
    dataset: {},
    children: [],
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, force) => { if (force === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (force) classes.add(c); else classes.delete(c); },
      contains: (c) => classes.has(c),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    removeAttribute: (k) => attrs.delete(k),
    appendChild: () => el,
    replaceChildren: () => {},
    hasChildNodes: () => false,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => el,
    querySelectorAll: () => [],
    closest: () => null,
    contains: () => false,
    getContext: () => null,
    focus: () => {},
    select: () => {},
  };
  return el;
}

function installMinimalNoopDom() {
  if (typeof globalThis.document === 'undefined') {
    const dummy = makeDummyEl();
    globalThis.document = {
      hidden: false,
      visibilityState: 'visible',
      documentElement: dummy,
      body: dummy,
      getElementById: () => dummy,
      querySelector: () => dummy,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
      createElement: () => makeDummyEl(),
    };
  }
}

async function main() {
  installMinimalNoopDom();
  const { tmpDir, outMjs } = buildTabLeaseBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    const cases = [
      ['M0', runM0BaselineAudit],
      ['TL-01', runTL01TwoTabsAndThirdColdStart],
      ['TL-02', runTL02EmptySecondHeroExpertAndReadFailure],
      ['TL-03', runTL03RevokedAndStandbyWriteDenial],
      ['TL-04', runTL04OrderedDrainAndDelayedTx],
      ['TL-05+TL-06', runTL05AndTL06FailureBranchesAndSplitCrash],
      ['TL-07', runTL07RoundTripMultiHeroAndCrossDomainStash],
      ['TL-08', runTL08RaceDuplicateDropAndRequesterClose],
      ['TL-09', runTL09ExpertSafetyPrecheck],
      ['TL-10', runTL10PlatformDegradationMatrix],
      ['TL-11', runTL11FrozenTabVsCrashRecovery],
      ['TL-12', runTL12OfflineAccrualAndNoDoubleClaim],
      ['TL-13', runTL13ReloadBfcacheAndNoDuplicateClocks],
      ['TL-14', runTL14HandoffSummaryMismatchAndCorruptGuard],
    ];
    for (const [id, fn] of cases) {
      mod.UiShell.resetTabLeaseUiControllerForTest();
      await fn(mod);
      console.log(`  [PASS] ${id}`);
    }
    console.log(`[V4.1 Tab Lease Suite GREEN] M0 + TL-01..TL-14 (${cases.length} groups) ALL PASSED.`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[Tab Lease Suite FAILED]', err);
  process.exit(1);
});
