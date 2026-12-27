import assert from 'node:assert/strict';
import { createScenarioFixture, loadBalanceCoreModule } from '../v41/balance_sim_core.mjs';

const m = await loadBalanceCoreModule();
const stage = m.RealStageBridge;
const assassin = 'shadow_assassin';
for (const [doctrine, x] of [['A', 2.05], ['B', 5.82], ['C', 5.82]]) {
  assert.equal(stage.isHeroMeleeVanguard(assassin, { doctrine }), doctrine !== 'A');
  assert.equal(stage.getBaseFormationHeroX(assassin, { doctrine }), x);
}

for (const fc of [false, true]) {
  const bankName = fc ? 'fc8_units' : 'hd2d_units';
  const bank = stage.imgCache[bankName];
  const decoded = key => {
    const meta = stage.nanoBananaRaw[bankName][key];
    assert.ok(meta, `${bankName}/${key}`);
    return { ...meta, img: { complete: true, naturalWidth: meta.w } };
  };
  for (const [mastery, key, fallback] of [
    ['necrotic_artifice', 'necromancer_hex_2c', 'necrotic_artifice'],
    ['holy_crusader', 'crusader_hymn_5c', 'holy_crusader'],
    [assassin, 'assassin_shadow_6c', 'assassin_martial_6b'],
  ]) {
    const hero = { kind: 'sorc', mastery, doctrine: 'C' };
    assert.equal(stage.resolveUnitAssetKey(hero, fc), key);
    assert.equal(stage.resolveUnitAssetKey({ ...hero, spriteKey: mastery }, fc), mastery);
    assert.equal(stage.resolveUnitAssetKey({ ...hero, doctrine: 'A' }, fc), mastery);
    bank[fallback] = decoded(fallback);
    bank[key] = { img: { complete: false } };
    assert.equal(stage.getUnitSprite(hero, fc), bank[fallback]);
    bank[key] = decoded(key);
    assert.equal(stage.getUnitSprite(hero, fc), bank[key]);
  }
  assert.equal(stage.resolveUnitAssetKey({ kind: 'sorc', mastery: assassin, doctrine: 'B' }, fc), 'assassin_martial_6b');
  const clone = { summonKey: 'sum_shadow_clone' };
  for (const key of ['assassin_shadow_6c', 'assassin_martial_6b']) {
    const sprite = stage.getUnitSprite(clone, fc);
    assert.equal(sprite.img, bank[key].img);
    assert.ok(sprite.spectralAlpha > 0 && sprite.spectralAlpha < 1);
    assert.equal(bank[key].spectralAlpha, undefined, 'fallback must not fade the hero');
    delete bank[key];
  }
  assert.equal(stage.getUnitSprite(clone, fc), null);
  bank.sum_shadow_clone = decoded('sum_shadow_clone');
  assert.equal(stage.getUnitSprite(clone, fc), bank.sum_shadow_clone);
}

function fixture(masteryId, branch) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === masteryId);
  const fx = createScenarioFixture(m, { pm, branch, tier: 'rare', mode: 'waves', seed: 1 });
  Object.assign(m.ChronicleRuntime, { initialized: true, getActiveSlot: fx.chronicle.getActiveSlot });
  Object.defineProperty(m.ChronicleRuntime, 'v4Session', { value: fx.runtime, configurable: true });
  return fx;
}

const clones = units => units.filter(u => u.summonKey === 'sum_shadow_clone');
const ids = units => clones(units).map(u => u.id);
for (const [branch, count, speed] of [['L', 2, 1], ['R', 1, 5]]) {
  const { w, chronicle, runtime } = fixture('6C', branch);
  m.Game.speedMult = speed;
  assert.deepEqual(ids(stage.buildSnapshot(0)), []);
  const step = slot => m.stepFrameV4(w, { emitStageProjection: false, choose: ready => ready(slot) ? { slot, multiplier: 1 } : null });
  step('U');
  const initial = stage.buildSnapshot(0);
  assert.equal(ids(initial).length, count);
  assert.equal(new Set(ids(initial)).size, count);
  assert.equal(new Set(clones(initial).map(u => `${u.x}:${u.lane}`)).size, count);
  assert.ok(clones(initial).every(u => u.hideOverheadBars && u.id !== 'sorc'));
  const attacks = new Set();
  for (let f = 0; f < 100; f++) {
    step(f < 50 ? 'P' : 'Q');
    const units = stage.buildSnapshot(0);
    const hero = units[0];
    if (w.activeAction?.slot === 'P' || w.activeAction?.slot === 'Q') {
      assert.equal(hero.slot, w.activeAction.slot);
      assert.ok(hero.isMeleeAct && hero.x > 5);
      attacks.add(hero.slot);
    }
    assert.deepEqual(ids(units), ids(initial));
    for (const fc of [false, true]) {
      assert.equal(stage.resolveUnitAssetKey(hero, fc), 'assassin_shadow_6c');
      for (const u of clones(units)) assert.equal(stage.resolveUnitAssetKey(u, fc), 'sum_shadow_clone');
    }
  }
  assert.deepEqual(attacks, new Set(['P', 'Q']));
  const group = w.hero.shadowClonesV46;
  group.count = 1;
  assert.deepEqual(ids(stage.buildSnapshot(0)), ids(initial).slice(0, 1));
  m.spawnZoneWaveV4(chronicle, runtime);
  const next = ids(stage.buildSnapshot(0));
  assert.equal(next.length, 1, 'the still-live group is projected in the new wave');
  assert.ok(!ids(initial).includes(next[0]), 'old wave IDs must retire');
  group.count = 0;
  assert.deepEqual(ids(stage.buildSnapshot(0)), []);
  group.count = 1;
  w.frame = group.endFrame;
  assert.deepEqual(ids(stage.buildSnapshot(0)), []);
}
const { w } = fixture('6A', 'L');
w.hero.shadowClonesV46 = { count: 2, endFrame: w.frame + 10 };
const back = stage.buildSnapshot(0);
assert.deepEqual(ids(back), []);
assert.equal(back[0].x, 2.05);
assert.equal(stage.resolveUnitAssetKey(back[0]), assassin);
console.log('[T01/M03] 6A/B/C formation, both sprite banks and fallbacks, 6C clone lifecycle passed');
