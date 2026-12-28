import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export { V4_STATIC_REGISTRY_BUNDLE as registry } from './src/core-sim/v4/masteries/registry.ts';
    export { evaluateSecondaryFourCardsV44 as project } from './src/core-sim/v4/uiProjection/secondaryFourCardsV44.ts';
    export { INHERITED_T_REPLACEMENT_METAS_V44 as metas } from './src/core-sim/v4/masteries/secondaryAndKeystone/resonanceProfilesV44.ts';
  ` }, bundle: true, write: false, platform: 'node', format: 'cjs',
});
const mod = {};
new Function('module', bundle.outputFiles[0].text)(mod);
const { registry, project, metas } = mod.exports;
assert.equal(registry.dualPairs.length, 56);
assert.equal(registry.classExpertises.length, 8);

function audit(primaryClassId, m) {
  const secondaryPoints = { r: 0, t: 0, inh: 0, k: 0 };
  for (const choice of m.inheritanceChoices) {
    const secondary = {
      kind: m.masteryId ? 'dual_class' : 'class_expertise', secondaryMasteryId: m.masteryId,
      secondaryClassId: m.classId, inheritanceChoiceId: choice.choiceId,
      resonanceChoiceId: m.resonanceChoices[0].choiceId, transmutationChannels: [],
    };
    const build = {
      primaryClassId, primaryMasteryId: registry.primaryMasteries.find(p => p.classId === primaryClassId).masteryId,
      level: 60, normalMilestonesCleared: 5, branchChoice: 'L',
      primaryPoints: { P: 4, Q: 10, T: 4, U: 4 }, secondaryPoints, secondary,
      allocatedAttributes: { str: 40, dex: 40, vit: 60, ene: 40 }, activeSlotReplacements: [],
    };
    const { inheritanceCard: ic, resonanceCard: rc, transmutationCard: tc, keystoneCard: kc } = project({ compileInput: { build } });
    assert.equal(ic.selected?.choiceId, choice.choiceId);
    assert.equal(ic.isZeroPointPreview, true);
    assert.ok(ic.summaryLineZh.startsWith('投 1 点即享 1 级效果：') && ic.summaryLineZh.length > 18, choice.choiceId);
    assert.deepEqual(rc.activeBenefitLines, []);
    if (choice.replacesSlot === 'T') {
      assert.equal(ic.formLabelZh, '主动·替换 [5] 号技能');
      assert.ok(ic.previewCooldownSec > 0);
      assert.ok(ic.summaryLineZh.includes(`${metas[choice.choiceId].manaCost} 点魔力`));
    }
    for (const text of [rc.ruleTagZh, tc.ruleTagZh, ic.ruleTagZh, kc.ruleTagZh, ic.summaryLineZh, tc.channel1.summaryLineZh]) {
      assert.doesNotMatch(text, /硬点|软点|接管战术槽|有向契印|联合缺口/);
    }
  }
}
for (const pair of registry.dualPairs) {
  for (const variant of pair.variants) audit(pair.primaryClassId, registry.secondaryMasteries.find(m => m.masteryId === variant.secondaryMasteryId));
}
for (const m of registry.classExpertises) audit(m.classId, m);
console.log('[PASS] test_v48_20 56 dual pairs & 8 class expertises 0-pt Inheritance preview, cooldown & plain-language copy verified');
