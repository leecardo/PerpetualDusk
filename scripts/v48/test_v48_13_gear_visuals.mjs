import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/render-stage/gearVisualsV48.ts'], bundle: true, format: 'esm', write: false });
const { GearVisualsV48, gearSprites } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].contents).toString('base64')}`);
assert.equal(gearSprites.size, 9);
for (const sprite of gearSprites.values()) for (const style of ['hd2d', 'fc8']) {
  assert(existsSync(`public/assets/sprites/${style}_vfx/${sprite}.webp`), sprite);
}
const fx = new GearVisualsV48();
const hits = [...gearSprites.keys()].map(effectId => ({ effectId, targetId: 'enemy', damage: 1 }));
const positions = [{ uid: 'enemy', x: 4, lane: 2 }];
fx.ingest([...hits, { ...hits[0], damage: 0 }, { ...hits[0], targetId: 'missing' }], positions);
assert.equal(fx.active.length, 9);
fx.ingest(Array(100).fill(hits[0]), positions);
assert.equal(fx.active.length, 12);
fx.reset();
assert.equal(fx.active.length, 0);
fx.ingest(hits, positions);
const ctx = { globalAlpha: 1, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {} };
let draws = 0;
for (let i = 0; i < 10; i++) fx.draw(ctx, (x, lane) => ({ sx: x, sy: lane }), () => draws++);
assert.equal(draws, 90);
assert.equal(fx.active.length, 0);
console.log('M03 gear visuals: nine effects, both atlases, stale targets and cap OK');
