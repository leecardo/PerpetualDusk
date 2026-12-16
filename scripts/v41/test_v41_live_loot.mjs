import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const bundle = await build({ stdin: { resolveDir: process.cwd(), contents: `
  export * from './src/core-sim/index.ts';
  export * from './src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts';
  export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts';
  export * from './src/core-sim/v4/math/defenseMitigation.ts';
  export * from './src/storage-adapter/v41/envelopeValidatorV41.ts';
` }, bundle: true, platform: 'node', format: 'cjs', write: false });
const module = {};
new Function('module', 'require', bundle.outputFiles[0].text)(module, createRequire(import.meta.url));
const m = module.exports;
const hero = { level: 90, normalMilestonesCleared: 5, primaryClassId: 'c1_elementalist', primaryMasteryId: '1A',
  primaryPoints: { P: 20, Q: 15, T: 5, U: 5 }, branchChoice: 'L', secondary: { kind: 'none', transmutationChannels: [] },
  secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 }, allocatedAttributes: { str: 80, dex: 80, vit: 80, ene: 80 }, activeSlotReplacements: [] };
const fresh = m.createFreshPioneerSessionV41({ accountId: 'drops', slotId: 'loot', domain: 'normal', heroName: '旅人', build: hero });
const session = initialSession => new m.V41LiveSession({ initialSession, catalog: m.FORMAL_CATALOG_V41 });
const live = session(fresh);
const fake = m.instantiateSunderRelicV41('fire', 'unowned');
assert.equal((await live.commitIntent({ kind: 'equip_relic', relic: fake, relicUid: fake.relicUid, expectedRev: 0 })).errorCode, 'RELIC_NOT_OWNED');
const wave = (claimId, extra = {}) => ({ kind: 'settle_wave_loot_v41', claimId, areaLevel: 90, rollMaterialDrop: true, ...extra });
let state = { ...fresh, difficulty: 'hell' };
for (let i = 1; i <= 10000; i++) state = m.applyStashOrCombatIntentV41(state, wave(i), 50).next;
const { jewels, relics } = state.wallet;
assert.equal(new Set(jewels.filter(j => j.rarity === 'unique').map(j => j.label)).size, 18);
assert.equal(new Set(relics.map(r => r.relicDefId)).size, 24);
assert.ok(jewels.some(j => j.rarity === 'rare'));
assert.equal(new Set([...jewels.map(j => j.jewelUid), ...relics.map(r => r.relicUid)]).size, jewels.length + relics.length);
const owned = session(JSON.parse(JSON.stringify(state)));
const relic = relics.find(r => r.isSunderRelic);
const equip = { kind: 'equip_relic', relicUid: relic.relicUid, expectedRev: 0 };
assert.ok((await owned.commitIntent(equip)).ok);
assert.equal(owned.getSession().wallet.relics.length, relics.length - 1);
assert.equal((await owned.commitIntent(equip)).errorCode, 'STALE_REV');
assert.equal((await owned.commitIntent({ ...equip, expectedRev: 1 })).ok, false);
assert.ok((await owned.commitIntent({ ...equip, kind: 'unequip_relic', expectedRev: 1 })).ok);
assert.deepEqual(owned.getSession().wallet.relics.at(-1), relic);
assert.equal((await owned.commitIntent(wave(10000, { expectedRev: 2 }))).errorCode, 'DUPLICATE_OR_STALE_CLAIM_WATERMARK');
