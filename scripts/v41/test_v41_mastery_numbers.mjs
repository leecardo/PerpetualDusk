import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createIsolatedViewportContext } from './m4_mini_dom_harness.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-mastery-numbers-'));
try {
  const outfile = path.join(tmp, 'numbers.mjs');
  await build({ stdin: { contents: `export * from './src/ui-shell/controllers/masteryNumbers.ts'; export { V4_STATIC_REGISTRY_BUNDLE } from './src/core-sim/v4/masteries/registry.ts';`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', outfile, plugins: [{ name: 'test-sprites', setup(b) { b.onResolve({ filter: /^virtual:/ }, args => ({ path: args.path, namespace: 'test' })); b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export default null;' })); } }] });
  const m = await import(pathToFileURL(outfile));
  const doc = createIsolatedViewportContext('', 390, 844).document;
  const box = doc.createElement('div');
  const rows = () => box.querySelectorAll('tr').map(row => row.querySelectorAll('td').map(td => td.textContent));
  const validate = html => {
    assert.doesNotMatch(html, /undefined|NaN/);
    assert.equal(html.includes('尚未接入战斗'), false, 'All secondary transmutation outputs are now wired in V4.3');
    box.innerHTML = html;
    assert.ok(box.querySelectorAll('table').length > 0);
  };
  for (const mastery of m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries) {
    validate(m.primaryNumbersHtml(mastery));
    assert.ok(box.textContent.includes('本路线独立数值公式'));
    assert.ok(box.textContent.includes('1+') || box.textContent.includes('1 +'));
    for (const slot of Object.values(mastery.slots)) assert.ok(box.textContent.includes(slot.label));
    const growth = rows().filter(row => row.length === 3 && /^\d+$/.test(row[0]));
    assert.equal(growth.length, 40);
    assert.deepEqual(growth[0], ['1', '100%', '5.5%']);
    assert.deepEqual(growth[25], ['26', '237.5%', '3%']);
    assert.deepEqual(growth[34], ['35', '264.5%', '1.8%']);
    assert.deepEqual(growth[39], ['40', '273.5%', '已满']);
  }
  const expectedWiredPhrases = {
    cd_recovery: '缩短技能主动冷却',
    charge_retain_rate: '保留概率',
    field_period_speed: '自然灾变领域脉冲周期',
  };
  for (const spec of [...m.V4_STATIC_REGISTRY_BUNDLE.secondaryMasteries, ...m.V4_STATIC_REGISTRY_BUNDLE.classExpertises]) {
    validate(m.secondaryNumbersHtml(spec));
    const details = box.querySelectorAll('details');
    assert.equal(details.length, spec.resonanceChoices.length + spec.transmutationChannels.length + spec.inheritanceChoices.length);
    for (const detail of details) assert.equal(detail.querySelectorAll('tr').length, 16, detail.getAttribute('data-detail-key'));
    for (const choice of [...spec.resonanceChoices, ...spec.transmutationChannels, ...spec.inheritanceChoices]) assert.ok(box.textContent.includes(choice.label));
    for (const channel of spec.transmutationChannels) {
      if (channel.outputStat in expectedWiredPhrases) {
        const detail = details.find(el => el.getAttribute('data-detail-key') === `trans:${channel.channelId}`);
        assert.ok(detail.textContent.includes(expectedWiredPhrases[channel.outputStat]), channel.channelId);
      }
    }
  }
  validate(m.secondaryNumbersHtml({ resonanceChoices: [{ choiceId: 'test', label: '<img src=x onerror=alert(1)>', focusTags: ['defense'] }], transmutationChannels: [], inheritanceChoices: [] }));
  assert.equal(box.querySelectorAll('img').length, 0, 'Labels must be escaped');
  assert.deepEqual(rows()[1], ['1', '1.8%', '0 / 0.45', '8', '1×']);
  assert.deepEqual(rows()[15], ['15', '14.4%', '0 / 6.75', '120', '1×']);
  validate(m.keystoneNumbersHtml());
  assert.deepEqual(rows()[1], ['1', '1.025×', '1.03×']);
  assert.deepEqual(rows()[15], ['15', '1.375×', '1.45×']);
  console.log('PASS: 18 primary growth/formula pages, 18 secondary + 8 expertise choices, 15-point tables, wired V4.3 outputs, keystone limits and HTML escaping');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
