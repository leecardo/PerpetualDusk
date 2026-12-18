#!/usr/bin/env node
/**
 * PerpetualDusk V4 · End-to-End Browser Boot, Campfire Creation & Archive Import/Export Acceptance Gate
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function buildIsolatedTestBundle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-v4-e2e-'));
  const entryTs = path.join(tmpDir, 'e2e_entry.ts');
  const stubSprites = path.join(tmpDir, 'stub_sprites.mjs');
  fs.writeFileSync(stubSprites, 'export default null;\n', 'utf8');
  const outMjs = path.join(tmpDir, 'e2e_bundle.mjs');
  fs.writeFileSync(
    entryTs,
    [
      `export * from ${JSON.stringify(path.join(ROOT, 'src/storage-adapter/index.ts'))};`,
      `export * from ${JSON.stringify(path.join(ROOT, 'src/core-sim/index.ts'))};`,
      `export { attachStageAndChronicleUiExtensions } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/ceremonyAndStageUiController.ts'))};`,
      `export { HoradricDevInspector } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/devInspectorController.ts'))};`,
      `export { RuinsUxRuntime } from ${JSON.stringify(path.join(ROOT, 'src/ui-shell/controllers/ruinsUxController.ts'))};`,
    ].join('\n'),
    'utf8',
  );
  const esbuildBin = path.join(ROOT, 'node_modules/.bin/esbuild');
  execFileSync(
    esbuildBin,
    [
      entryTs, '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
      `--outfile=${outMjs}`, '--loader:.woff2=empty', '--loader:.webp=empty', '--loader:.css=empty',
      `--alias:virtual:perpetual-dusk-inline-sprites=${stubSprites}`,
    ],
    { cwd: ROOT, stdio: 'pipe' },
  );
  return { tmpDir, outMjs };
}

async function verifyBootAndInitStage7(mod) {
  const {
    createSimulatedIdbHostV4, IndexedDbV4StorageAdapter, createV4BackedPlatformStorageAdapter,
    ChronicleRuntime, Stage7Runtime, Stage8Runtime, HoradricDevInspector, RuinsUxRuntime,
    Game, attachStageAndChronicleUiExtensions,
  } = mod;

  attachStageAndChronicleUiExtensions();
  assert.equal(typeof Stage7Runtime.initStage7, 'function', 'Stage7Runtime.initStage7 must be a function');
  Stage7Runtime.initStage7();
  assert.ok(Game.gambits.some((g) => g && g.kind === 'anti_affix_ward'), 'initStage7 must inject anti_affix_ward');
  assert.ok(Stage7Runtime.AFFIX_DEFS.conviction_aura, 'Stage7Runtime.AFFIX_DEFS must exist');
  assert.ok(Stage8Runtime.FARM_ROUTES.tz_sanctuary, 'Stage8Runtime.FARM_ROUTES must exist');
  assert.equal(typeof RuinsUxRuntime.getCurrentNodeMinWaves, 'function');

  const idbHost = createSimulatedIdbHostV4();
  const idbBackend = idbHost.createBackend('PerpetualDuskChronicleDB_v4');
  const v4IdbAdapter1 = new IndexedDbV4StorageAdapter(idbBackend);
  const platformAdapter1 = createV4BackedPlatformStorageAdapter(v4IdbAdapter1, { accountId: 'e2e_pioneer' });
  ChronicleRuntime.setStorageAdapter(platformAdapter1);
  ChronicleRuntime.bindV4RuntimeSession(
    {
      backendName: 'indexeddb',
      readEnvelope: async (accountId, domain, slotId) => (await v4IdbAdapter1.loadSlot({ accountId, domain, slotId })).envelope,
      writeEnvelopeCas: async (draft, expectedRev) => {
        const r = await v4IdbAdapter1.commitSlotCas(
          { accountId: draft.accountId, domain: draft.domain, slotId: draft.slotId },
          draft,
          { expectedRev },
        );
        return { ok: r.status === 'COMMITTED', currentRev: r.committedRev ?? expectedRev };
      },
    },
    { accountId: 'e2e_pioneer' },
  );

  await ChronicleRuntime.init();
  assert.equal(ChronicleRuntime.initialized, true);
  assert.equal(ChronicleRuntime.hasActiveCharacter(), false);
  assert.equal(ChronicleRuntime.getActiveSlot().isStandbyPreview, true);
  const auditBoot = HoradricDevInspector.runInvariantAudit(true);
  assert.equal(auditBoot.ok, true, `Boot audit failed: ${JSON.stringify(auditBoot.checks.filter((c) => !c.ok))}`);
  assert.match(ChronicleRuntime.lastCrc32, /^[0-9a-f]{8}$/i);
  return { idbHost, idbBackend };
}

async function verifyCreationAndReload(mod, idbHost, idbBackend) {
  const {
    IndexedDbV4StorageAdapter, createV4BackedPlatformStorageAdapter,
    ChronicleRuntime, Game, stepSingleTick,
  } = mod;

  assert.equal(
    ChronicleRuntime.createNewCharacterSlot('同修冲突', 'softcore', 'storm_sorcery', 'storm_sorcery', 'pure_zero_legacy_lv1'),
    false,
  );
  const createdSc = ChronicleRuntime.createNewCharacterSlot(
    '暮火猎影', 'softcore', 'valkyrie_ranger', 'shadow_assassin', 'pure_zero_legacy_lv1',
  );
  assert.ok(createdSc && createdSc.slotId);
  assert.equal(ChronicleRuntime.hasActiveCharacter(), true);
  assert.equal(ChronicleRuntime.getActiveSlot().heroName, '暮火猎影');
  assert.equal(ChronicleRuntime.getActiveSlot().primaryMastery, 'valkyrie_ranger');
  assert.equal(ChronicleRuntime.getActiveSlot().secondaryMastery, 'shadow_assassin');
  assert.equal(ChronicleRuntime.getActiveSlot().level, 1);
  assert.ok(Game.equipped.weapon && Game.equipped.armor && Game.equipped.shield);
  assert.equal(ChronicleRuntime.v4Session.getActiveDomain(), 'normal');
  assert.equal(ChronicleRuntime.v4Session.getDomainSnapshot().build.primaryClassId, 'c7_ranger');

  for (let i = 0; i < 40; i++) stepSingleTick();
  assert.ok(Game.combat.tick >= 40);
  Game.drawer.materials.gold = 7788;
  Game.drawer.materials.arcane_dust = 42;
  await ChronicleRuntime.flushToIdb(true);

  const createdHc = ChronicleRuntime.createNewCharacterSlot(
    '铁誓圣骑', 'hardcore', 'holy_crusader', 'zealot_penitent', 'pure_zero_legacy_lv1',
  );
  assert.ok(createdHc && createdHc.slotId);
  assert.equal(ChronicleRuntime.slots.length, 2);
  assert.equal(ChronicleRuntime.v4Session.getActiveDomain(), 'expert');
  assert.equal(Game.drawer.materials.gold, 0);
  await ChronicleRuntime.flushToIdb(true);

  assert.deepEqual(Array.from(idbHost.openedDatabases), ['PerpetualDuskChronicleDB_v4']);
  ChronicleRuntime.slots = [];
  ChronicleRuntime.realms = {};
  ChronicleRuntime.itemsLedger = {};
  ChronicleRuntime.activeSlotId = '';
  const reloadAdapter = createV4BackedPlatformStorageAdapter(new IndexedDbV4StorageAdapter(idbBackend), { accountId: 'e2e_pioneer' });
  await ChronicleRuntime.init(reloadAdapter);

  assert.equal(ChronicleRuntime.slots.length, 2);
  assert.deepEqual(ChronicleRuntime.slots.map((s) => s.heroName), ['暮火猎影', '铁誓圣骑']);
  ChronicleRuntime.loadSlotIntoLiveGame(createdSc.slotId, false);
  assert.equal(Game.drawer.materials.gold, 7788);
  assert.equal(Game.drawer.materials.arcane_dust, 42);
}

async function verifyArchiveExportWipeAndImport(mod) {
  const { ChronicleRuntime, Stage8Runtime, HoradricDevInspector, Game, encodeBase64Utf8V4 } = mod;

  const exportedCode = ChronicleRuntime.exportArchiveString();
  assert.ok(exportedCode.startsWith('PD-CHRONICLE-V4-') && exportedCode.length > 250);

  await ChronicleRuntime.wipeAllChronicleData();
  assert.equal(ChronicleRuntime.slots.length, 0);
  assert.equal(ChronicleRuntime.hasActiveCharacter(), false);
  assert.equal(Game.drawer.materials.gold, 0);

  assert.equal(await ChronicleRuntime.importArchiveString('INVALID-PREFIX-1234'), false);
  assert.equal(await ChronicleRuntime.importArchiveString(exportedCode.slice(0, -6) + 'AAAAAA'), false);
  assert.equal(ChronicleRuntime.slots.length, 0);

  assert.equal(await ChronicleRuntime.importArchiveString(exportedCode), true);
  assert.equal(ChronicleRuntime.slots.length, 2);
  assert.equal(ChronicleRuntime.getActiveSlot().heroName, '暮火猎影');
  assert.equal(Game.drawer.materials.gold, 7788);
  assert.ok(Game.equipped.weapon && Game.equipped.armor);

  const legacyPayload = {
    v: 26,
    slots: [ChronicleRuntime.slots[0]],
    realms: { 'softcore:pioneer_s1': ChronicleRuntime.realms['softcore:pioneer_s1'] },
    itemsLedger: Object.fromEntries(
      Object.entries(ChronicleRuntime.itemsLedger).filter(([, it]) => String(it.realmKey || '').startsWith('softcore:')),
    ),
    activeSlotId: ChronicleRuntime.slots[0].slotId,
  };
  // V4.2 F02 retires both V2 prefixes, even when the inner archive is well-formed.
  const snapshot = () => structuredClone({
    slots: ChronicleRuntime.slots, activeSlotId: ChronicleRuntime.activeSlotId,
    realms: ChronicleRuntime.realms, itemsLedger: ChronicleRuntime.itemsLedger,
  });
  const before = snapshot();
  for (const prefix of ['PD-CHRONICLE-V2-', 'D2CHRONICLE-V2-']) {
    const legacyCode = prefix + encodeBase64Utf8V4(JSON.stringify(legacyPayload));
    assert.equal(await ChronicleRuntime.importArchiveString(legacyCode), false);
    assert.deepEqual(snapshot(), before);
    assert.equal(Game.drawer.materials.gold, 7788);
  }

  const routeEval = Stage8Runtime.evaluateSlotForRoute(ChronicleRuntime.getActiveSlot(), false);
  assert.ok(routeEval.estDps > 0 && routeEval.effTtk > 0);
  const mcRes = Stage8Runtime.executeParallelMonteCarlo(7200, false, false);
  assert.equal(mcRes.dryRun, true);
  assert.ok(Stage8Runtime.lastReportHtml.includes('V4 同核沙盒无损推演'));

  const finalAudit = HoradricDevInspector.runInvariantAudit(true);
  assert.equal(finalAudit.ok, true, `Post-E2E audit failed: ${JSON.stringify(finalAudit.checks.filter((c) => !c.ok))}`);
}

async function runAcceptance() {
  const { tmpDir, outMjs } = buildIsolatedTestBundle();
  try {
    const mod = await import(pathToFileURL(outMjs).href);
    const { idbHost, idbBackend } = await verifyBootAndInitStage7(mod);
    await verifyCreationAndReload(mod, idbHost, idbBackend);
    await verifyArchiveExportWipeAndImport(mod);
    console.log(
      '[V4 Browser E2E Acceptance GREEN] initStage7 + 9/9 Invariant Audit + Dual-Realm Character Creation + PerpetualDuskChronicleDB_v4 Reload Persistence + V4 Archive Export/Wipe/Import + V2 Rejection ALL PASSED.',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runAcceptance().catch((err) => {
  console.error('[V4 Browser E2E Acceptance FAILED]', err);
  process.exit(1);
});
