import assert from 'node:assert/strict';
import { campFrames, maneuverFrames, dodgeFrames } from '../../src/core-sim/v4/runtime/mobilityV48.ts';

for (const [gear, camp, active, recovery] of [
  [-10, 8, 150, 10], [0, 8, 150, 10], [30, 7, 129, 10], [40, 7, 125, 9],
  [60, 6, 120, 9], [102, 6, 113, 9], [103, 6, 113, 9], [1e9, 6, 113, 9],
]) {
  assert.deepEqual([campFrames(gear, gear), maneuverFrames(gear), dodgeFrames(gear, 0)], [camp, active, recovery]);
}
assert.equal(campFrames(15, 0), 8);
assert.equal(campFrames(20, 0), 7);
assert.equal(campFrames(55, 40), 7);
assert.equal(dodgeFrames(40, 100), 5);
assert.equal(dodgeFrames(0, 1e6), 1);
console.log('T04 mobility breakpoints passed');
