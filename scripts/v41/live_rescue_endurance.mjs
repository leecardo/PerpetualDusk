import assert from 'node:assert/strict';

// Controlled incoming waves, not campaign clears. Observe intermediate HP writes so two
// hits, a potion and a death on the same tick don't collapse into one net HP delta.
export function measureRescue(fresh, mode) {
  const { mod, c } = fresh();
  const enabled = mode !== 'disabled';
  const threshold = 40;
  mod.Game.gambits = [{ kind: 'merc_heal', enabled, threshold }];
  c.hero.hp = c.hero.maxHp = 1_000_000;
  c.merc.hp = 100;
  c.belt.heal = mode === 'empty' ? 0 : 4;
  c.belt.rejuv = mode === 'empty' ? 0 : 4;
  const report = {
    mode, seed: '0x20261215', difficulty: 'normal', merc: 'act2_desert', gear: 'none', preset: 'balanced',
    waves: 100, frames: 0, hits: 0, damage: 0, crossings: 0, eligible: 0, healed: 0,
    start: { ...c.belt }, emptyFrames: 0, refills: 0, freeRevives: 0, aliveFrames: 0,
    deaths: { oneShot: 0, aboveThreshold: 0, disabled: 0, empty: 0, sameFrameLimit: 0 },
  };
  mod.Game.mercType = report.merc;
  let hp = c.merc.hp;
  const empty = () => c.belt.heal + c.belt.rejuv === 0;
  Object.defineProperty(c.merc, 'hp', {
    get: () => hp,
    set(next) {
      if (next < hp) {
        report.hits++; report.damage += hp - next;
        if (next > 0 && hp > threshold && next <= threshold) report.crossings++;
        if (next > 0 && next <= threshold && enabled && !empty() && c.merc.healingPotionTick !== c.tick) report.eligible++;
        if (next === 0) {
          if (hp === c.merc.maxHp) report.deaths.oneShot++;
          else if (!enabled) report.deaths.disabled++;
          else if (empty()) report.deaths.empty++;
          else if (c.merc.healingPotionTick === c.tick) report.deaths.sameFrameLimit++;
          else if (hp > threshold) report.deaths.aboveThreshold++;
          else assert.fail(`unclassified death from ${hp} HP at ${c.tick}`);
        }
      } else if (next > hp) {
        if (hp === 0) report.freeRevives++;
        else report.healed++;
      }
      hp = next;
    },
  });
  const slot = { realm: 'normal', difficulty: report.difficulty, gambitPreset: report.preset };
  for (let wave = 0; wave < report.waves; wave++) {
    c.enemies = [0, 1].map(i => ({ id: `${wave}:${i}`, hp: 100, elapsed: 0, totalF: 25,
      atkDmg: mode === 'oneShot' ? 100 : mode === 'burst' ? 80 : 32 }));
    for (let frame = 0; frame < 125; frame++) {
      c.tick = ++report.frames;
      mod.stepMercRevivalV4(c);
      const before = c.belt.heal + c.belt.rejuv;
      if (hp > 0 && hp <= threshold && enabled && !empty()) report.eligible++;
      mod.stepEnemyCounterAndPotionsV4(c, {}, slot, {}, {}, c.enemies);
      if (c.belt.heal + c.belt.rejuv > before) report.refills++;
      if (empty()) report.emptyFrames++;
      if (hp > 0) report.aliveFrames++;
    }
  }
  report.end = { ...c.belt };
  report.deathsPer100 = Object.values(report.deaths).reduce((a, b) => a + b, 0);
  report.alivePct = +(100 * report.aliveFrames / report.frames).toFixed(2);
  assert.equal(report.refills, 0);
  assert.equal(report.freeRevives + Number(hp === 0), report.deathsPer100);
  assert.equal(report.healed, report.start.heal + report.start.rejuv - c.belt.heal - c.belt.rejuv);
  assert.equal(report.healed, report.eligible, 'every legal heal window must consume one bottle');
  return report;
}
