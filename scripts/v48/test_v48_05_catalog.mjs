import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: `
  export { ALL_187_ENDGAME_CATALOG_ITEMS_V46 as items, getThreePieceSetByIdV41 as set } from './catalogUniquesAndSetsV41';
  export { ALL_42_RUNEWORDS_V46 as words } from './runewordsV41';`, resolveDir: 'src/core-sim/v4/itemization' },
  bundle: true, write: false, platform: 'node', format: 'esm' });
const { items, set, words } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const pieces = items.filter(x => x.setId);
const unique = items.filter(x => x.rarity === 'unique');
const sets = new Set(pieces.map(x => x.setId));
assert.deepEqual([items.length, unique.length, pieces.length, sets.size, words.length], [187, 103, 63, 21, 42]);
assert.equal(new Set([...items.map(x => x.catalogId), ...words.map(x => x.runewordId)]).size, 229);
for (const id of sets) assert.equal(pieces.filter(x => x.setId === id).length, 3);
const changes = [
  ['v41_uniq_c1_frostfire_mantle', 'uniq_c1_shield_frost', 120],
  ['v41_rw_c4_thunder_sky', 'rw_thunder_sky_arc', 115],
  ['v41_uniq_c1_arc_conductor', 'proc_arc_bolt', 75],
  ['v41_uniq_c1_bipolar_staff', 'proc_frost_nova', 85],
  ['v41_uniq_c2_plague_fang', 'proc_catalysis_spore_bloom', 80],
  ['v41_uniq_c2_soulchain_belt', 'proc_kill_soul_feast', 55],
  ['v41_uniq_c3_nebula_band', 'proc_frost_nova', 65],
  ['v41_uniq_c4_ragnarok_blade', 'proc_parry_riposte', 90],
  ['v41_uniq_c5_sunward_buckler', 'proc_holy_pulse', 70],
  ['v41_uniq_c6_shadowveil_garb', 'proc_dodge_shadow_dart', 65],
  ['v41_uniq_c7_skybolt_quiver', 'proc_arc_bolt', 70],
  ['v41_uniq_c8_moonfang_ring', 'proc_dodge_shadow_dart', 60],
  ['v41_set_1A_arcweaver', 'proc_arc_bolt', 90],
  ['v41_set_4A_bloodreaver', 'proc_parry_riposte', 100],
  ['v46_set_6C_nightveil', 'proc_catalysis_spore_bloom', 90],
  ['v41_set_8B_bloodmoon_claw', 'proc_dodge_shadow_dart', 75],
  ['v46_rw_sanctuary_aegis', 'proc_holy_pulse', 80, '5B'],
  ['v46_rw_malediction_chains', 'proc_kill_soul_feast', 65, '2C'],
];
assert.equal(new Set(changes.map(([id]) => id)).size, 18);
const plan = changes.map(([id, effectId, D, route]) => {
  const s = sets.has(id) && set(id);
  const w = words.find(x => x.runewordId === id);
  const u = unique.find(x => x.catalogId === id);
  assert.ok(s || w || u, id);
  const old = s ? s.threePieceBonus : w ? w.buildPayload(w.rollableRange.min) : u.mechanismPayload;
  if (old.grantedTrigger) assert.equal(old.grantedTrigger.effectId, effectId);
  return { id, label: s ? s.setLabel : (w || u).label, source: w ? w.sequence : (s || u).acquisitionSource,
    entry: s ? pieces.filter(x => x.setId === id).map(x => x.catalogId) : [id],
    route: s ? s.primaryMasteryId : w ? route ?? '7A' : u.targetMasteries,
    scope: old.grantedTrigger ? 'instance' : w ? 'new-only' : 'catalog', old, effectId, D };
});
const path = 'docs/v4.8/M02_ITEMS.json';
if (process.argv.includes('--freeze')) writeFileSync(path, JSON.stringify(plan, null, 2) + '\n');
assert.deepEqual(JSON.parse(readFileSync(path)), JSON.parse(JSON.stringify(plan)));
console.log('T13: 187 grail items + 42 words; 18 contract IDs');
