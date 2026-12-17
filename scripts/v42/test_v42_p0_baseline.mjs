import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { runV4HygieneAudit } from '../check_v4_code_hygiene.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), 'pd-p0-'));
const read = path => readFileSync(join(root, path), 'utf8');
try {
  const audit = runV4HygieneAudit(root);
  assert.deepEqual(audit.violations, []);
  for (const { relPath, bytes } of audit.reports) {
    const dest = join(tmp, relPath);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, read(relPath).replace(/\r?\n/g, '\r\n'));
    if (/\/(frameStepper|sets18ThreePieceV41|catalogUniquesAndSetsV41)\.ts$/.test(relPath)) {
      assert.ok(bytes < (relPath.includes('catalog') ? 20 : 22) * 1024, relPath);
      console.log(relPath, bytes);
    }
  }
  assert.deepEqual(runV4HygieneAudit(tmp), audit);
  console.log(`F03 LF/CRLF: ${audit.checkedFiles} files, 0 violations`);

  const outfile = join(tmp, 'baseline.cjs');
  writeFileSync(join(tmp, 'sprites.js'), 'export default {};');
  buildSync({
    stdin: { resolveDir: root, contents: `
      export { playerCatalog } from './src/ui-shell/controllers/playerCatalog';
      export { queryCodexEntriesV41, getEndgameCatalogEntryByIdV41 } from './src/core-sim';
      export { APP_VERSION_RAW } from './src/releaseVersion';
      export { createRngStreamsV4, drawUint32V4 } from './src/core-sim/v4/foundation/rng';
      export * as fixture from './scripts/v42/fixturesV42';` },
    alias: { 'virtual:perpetual-dusk-inline-sprites': join(tmp, 'sprites.js') },
    platform: 'node', bundle: true, outfile,
  });
  const api = createRequire(import.meta.url)(outfile);
  assert.equal(api.APP_VERSION_RAW, JSON.parse(read('package.json')).version);
  const filter = { section: 'relic', keyword: '破免' };
  assert.equal(api.queryCodexEntriesV41(filter).length, 6);
  const cards = api.playerCatalog(filter);
  assert.equal(cards.length, 6);
  for (const { entryId, summaryText } of cards) {
    assert.match(summaryText, entryId.endsWith('_phys') ? /\+12%/ : /-35%/);
    if (entryId.endsWith('_magic')) assert.match(summaryText, /法力上限 -8%/);
  }
  for (const section of ['gem', 'rune', 'facet']) {
    const rows = api.playerCatalog({ section });
    assert.equal(rows.length, section === 'facet' ? 18 : 24);
    for (const { summaryText } of rows) {
      assert.match(summaryText, /\d/);
      if (section !== 'facet') assert.match(summaryText, /武器：.+法器：.+盾：.+靴：.+护甲\/首饰：.+/);
    }
  }
  const guide = read('src/ui-shell/controllers/v41MainCodexController.ts');
  assert.doesNotMatch(guide, /降低 70%/);
  assert.match(guide, /降低 35%.*8% 最大法力.*物理伤害增加 12%/);

  const { waypoint, wave, display, receipt, offlinePlan } = JSON.parse(JSON.stringify(api.fixture));
  assert.equal(display.waveId, wave.waveId);
  assert.equal(display.stageKey, waypoint.stageKey);
  assert.equal(wave.lootContextV42.waypointId, waypoint.waypointId);
  assert.equal(receipt.sequence, wave.waveNumber);
  assert.equal(receipt.characterId, offlinePlan.characterId);
  assert.equal(offlinePlan.samples.at(-1).waveId, wave.waveId);
  for (const id of wave.lootContextV42.namedMiCatalogIds) assert.ok(api.getEndgameCatalogEntryByIdV41(id), id);
  const banks = JSON.parse(read('src/render-stage/assets/spriteAtlasMeta.json'));
  for (const quality of ['hd2d', 'fc8']) {
    assert.ok(banks[`${quality}_stages`][display.stageKey]);
    for (const u of display.units) assert.ok(banks[`${quality}_units`][u.spriteKey]);
  }
  assert.deepEqual(api.createRngStreamsV4(4201), offlinePlan.rngStart);
  let state = offlinePlan.rngStart;
  for (const key of Object.keys(state)) {
    const { value, streams } = api.drawUint32V4(state, key);
    assert.deepEqual(streams, { ...state, [key]: value });
    state = streams;
  }
  assert.deepEqual(state, { combatHitAndCrit: 2664268060, triggerAndProc: 2785958633, lootAndForge: 28892792, encounterSpawn: 152475385 });
  console.log('F01/F05/version, contract fixtures and four RNG streams passed');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
