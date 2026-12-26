import assert from 'node:assert/strict';
import { VisualActionCadenceGovernorV48 as Governor, flurryMode } from '../../src/render-stage/v48VisualCadenceGovernor.ts';
import { UnifiedCombatPopAggregatorV48 as Pops, popText } from '../../src/render-stage/v48UnifiedPopAggregator.ts';
import { projectHitV48 } from '../../src/render-stage/v48HitProjection.ts';

for (const old of [true, false]) assert.deepEqual([209, 210, 239, 240].map(ms => flurryMode(ms, old)), [true, old, old, false]);
for (const hz of [30, 60, 120]) {
  for (const [frames, speed] of [[6, 1], [7, 1], [9, 2], [6, 5], [7, 5]]) {
    const g = new Governor();
    let next = 0, beats = 0, actions = 0;
    for (let i = 0; i < hz * 5; i++) {
      const fire = i * 1000 / hz >= next;
      if (fire) { next += frames * 40 / speed; actions++; }
      const out = g.step(i ? 1000 / hz : 0, speed, fire ? [frames] : [], { ended: true });
      if (i * 1000 / hz > 161) assert.equal(out.approach, 1);
      if (out.count) beats++;
      assert.ok(beats <= actions);
    }
    assert.ok(beats / 5 <= 5.5 && beats >= 17);
    if (speed === 1) assert.equal(beats, actions);
    else assert.ok(beats < actions);
  }
}
const g = new Governor();
assert.equal(g.step(0, 1, [6]).count, 1);
assert.equal(g.step(120, 1, []).phase, 0.5);
assert.equal(g.step(0, 5, []).phase, 0.5);
assert.equal(g.step(200, 5, [], { paused: true }).phase, 0.5);
assert.deepEqual(g.step(1, 5, [6], { accents: ['U', 'T', 'U'] }).accents, ['U', 'T']);
assert.equal(g.step(1000, 5, [], { resumed: true }).count, 0);
assert.equal(g.step(300, 5, []).count, 0);
g.step(0, 5, [], { cancel: true });
assert.equal(g.step(160, 5, []).mode, 'Idle');

const reports = [];
const make = width => new Pops(width, new Set(['arc', 'ice']), b => reports.push(b));
const hit = (category, subtype, targetId = 'mob') => ({ category, subtype, targetId, amount: 1.25, x: 8, y: 1 });
const arrow = hit('hero_direct', 'primary');
for (const [speed, window] of [[1, 200], [2, 240], [5, 300]]) {
  const p = make(768);
  p.tick(0, speed, Array(5).fill(arrow));
  p.tick(window - 1, 1, [{ ...arrow, crit: true }]);
  assert.equal(p.lines.length, 0);
  p.tick(window, 1, [arrow]);
  assert.equal(popText(p.lines[0]), '✦ primary -8 ×6');
  assert.equal(p.waiting, 1.25);
  p.tick(window + 1, 1, [arrow]);
  p.death('mob');
  assert.equal(p.displayed, 10);
  p.clear();
  p.tick(window + 2, 1, [arrow]);
  p.clear(true);
  assert.equal(p.waiting, 0);
  assert.equal(p.omitted, 1.25);
}
const p = make(768);
const burst = hit('burst_cashout', 'catalyst');
for (const t of [0, 119, 120]) p.tick(t, 1, [burst]);
assert.deepEqual(p.lines.map(l => l.count), [2, 1]);
p.clear();
p.tick(200, 1, [hit('gear_proc', 'arc'), hit('gear_proc', 'ice'), hit('ally_subentity', 'ally'),
  ...['poison', 'burn', 'bleed', 'frostbite'].map(s => hit('dot_natural', s, 'dot')),
  hit('hero_vital', 'heal', 'hero'), hit('hero_vital', 'payment', 'hero')]);
p.tick(400, 5);
assert.equal(p.lines.length, 9);
assert.equal(p.lines.filter(l => l.summary).length, 1);
assert.equal(p.lines[0].subtype, 'payment');
assert.equal(p.waiting, 0);
for (const width of [767, 768]) {
  const limit = width === 767 ? 8 : 12;
  const q = make(width);
  q.tick(0, 1, Array.from({ length: limit }, (_, i) => hit('ally_subentity', 'ally', String(i))));
  q.tick(200, 1);
  q.tick(519, 1, [burst]);
  assert.equal(q.omitted, 1.25);
  q.tick(520, 1, [burst]);
  assert.equal(q.lines.length, limit);
  assert.equal(q.displayed + q.omitted, (limit + 2) * 1.25);
  q.tick(1079, 1);
  assert.equal(q.lines.length, 1);
  q.tick(1080, 1);
  assert.equal(q.lines.length, 0);
}
assert.equal(reports.length, 2);
const event = { battle: 'a', wave: '1', frame: 12, sequence: 3, ownerId: 'hero', sourceId: 'ring',
  source: { kind: 'gear', triggerId: 'ring:0', effectId: 'arc' }, rootId: 'r', actionId: 'a',
  x: 10, y: 1, element: 'light', crit: false, result: 'damage', subtype: 'arc' };
const rows = [
  { ...event, hitIndex: 0, targetId: 'left', amount: Math.min(1, 459) },
  { ...event, hitIndex: 1, targetId: 'right', amount: 367.2 },
  { ...event, hitIndex: 2, targetId: 'hero', result: 'heal', amount: 3 },
  { ...event, hitIndex: 3, targetId: 'hero', result: 'absorb', amount: 20 },
];
const stats = { damage: 0, heal: 0, absorb: 0 };
for (const row of rows) stats[row.result] += row.amount;
const projection = make(768);
projection.tick(0, 1, rows.map(projectHitV48).filter(Boolean));
projection.death('left');
assert.equal(projection.displayed, 1);
projection.tick(200, 1);
assert.equal(projection.displayed, stats.damage + stats.heal);
assert.deepEqual(projection.lines.map(l => l.targetId), ['left', 'hero', 'right']);
assert.equal(projectHitV48({ ...rows[0], amount: 0 }), undefined);
console.log('T06/T07 visual clock and pop boundaries passed');
