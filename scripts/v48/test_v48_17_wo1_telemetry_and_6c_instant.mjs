#!/usr/bin/env node
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../..', import.meta.url)),
    contents: `export * from './src/core-sim/index.ts';
      export { stepCommittedActionV4 } from './src/core-sim/v4/hostSession/shellCommittedActionV4.ts';`,
  },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const core = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const heroBuild = {
  level: 28, normalMilestonesCleared: 0,
  primaryClassId: 'c6_assassin', primaryMasteryId: '6C',
  primaryPoints: { P: 8, Q: 8, T: 4, U: 4 }, branchChoice: 'L',
  secondary: { kind: 'none', transmutationChannels: [] },
  secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
  allocatedAttributes: { str: 20, dex: 20, vit: 20, ene: 20 }, activeSlotReplacements: [],
};
for (const total of [5, 6]) {
  const pools = core.evaluateSkillPoolsV4({ ...heroBuild, primaryPoints: { P: 3, Q: 2, T: total - 5, U: 0 } });
  assert.equal(pools.totalPrimaryHard, total);
  assert.equal(pools.slotUnlocked.U, total === 6);
}

const session = core.createFreshPioneerSessionV41({
  accountId: 'wo1', domain: 'normal', slotId: 'wo1', heroName: 'wo1', build: heroBuild, seed: 48,
});
const fp = core.computeBuildFingerprintV44(session, 'balanced');
const weaker = { ...heroBuild, primaryPoints: { ...heroBuild.primaryPoints, P: 7 } };
assert.notEqual(core.computeBuildFingerprintV44(session, 'speed'), fp);
assert.notEqual(core.computeBuildFingerprintV44({ ...session, build: weaker }, 'balanced'), fp);

const v41 = new core.V41LiveSession({ initialSession: session });
core.registerActiveV41SessionForHostV4(v41);
const pm6C = core.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(m => m.masteryId === '6C');
const slot = {
  slotId: 'wo1', level: 28, realm: 'softcore', primaryMastery: 'shadow_assassin', secondaryMastery: 'shadow_assassin',
  gambitPreset: 'balanced',
  charBuild: { allocationVersion: 1, doctrine: 'C', secMode: 'none', branchChoice: 'L', str: 20, dex: 20, vit: 20, ene: 20, priSkills: [4, 8, 0, 0, 0, 0], secSkills: [0, 0, 0, 0] },
  charBuildV2: { priRanks: { [pm6C.slots.Q.skillId]: 8, [pm6C.slots.U.skillId]: 4 } },
};
const chronicle = { getActiveSlot: () => slot };
const live = new core.V4LiveRuntimeSession({ accountId: 'wo1' });
live.syncFromShellSlot(slot);
const w = live.getLiveWorld();
w.build = heroBuild;
w.equipmentLoadout = undefined;
assert.equal(w.build.primaryMasteryId, '6C');
assert.deepEqual(w.build.primaryPoints, heroBuild.primaryPoints);
const enemy = w.enemies[0];
Object.assign(enemy, { life: 50000, maxLife: 50000, hp: 50000, maxHp: 50000 });
const c = {
  tick: 0, hero: { hp: 500, maxHp: 500, mana: 200, mp: 200, maxMana: 200, absorbShield: 0 },
  enemies: [{ id: enemy.id, name: '木桩', hp: 50000, maxHp: 50000 }],
};
const logs = [];
core.bindUiShellToPorts({ pushLog: msg => logs.push(msg) });
const snapshot = () => core.getLiveTacticsTelemetrySnapshotHostV44(chronicle);
let stats = snapshot();
assert.deepEqual(stats.slots.map(s => s.slot), ['T', 'P', 'Q', 'U']);
assert.deepEqual(stats.slots.map(s => s.hotkeyZh), ['[5]', '[6]', '[7]', '[8]']);
const castsU = snap => snap.slots.find(s => s.slot === 'U').committedCasts;
let transitions = 0;
for (let i = 0; i < 45; i++) {
  const previous = w.activeAction;
  const before = stats;
  logs.length = 0;
  core.StageBridge.burstFx.length = 0;
  c.tick++;
  core.stepCommittedActionV4(live, c, chronicle, slot, {}, {});
  stats = snapshot();
  if (previous && w.activeAction && previous !== w.activeAction) {
    transitions++;
    assert.equal(stats.totalDecisionPoints, before.totalDecisionPoints + 1);
  }
  if (castsU(stats) > castsU(before)) {
    assert.equal(c.instantSkillPulseV48?.skKey, 'light_bolt');
    assert.equal(c.instantSkillPulseV48.untilFrame, w.frame + 10);
    assert.ok(logs.some(msg => msg.includes('暗影分身')));
    assert.ok(core.StageBridge.burstFx.some(fx => fx.vfxKey === 'vfx_necrotic_curse'));
  }
}
assert.ok(transitions > 0);
assert.ok(stats.totalDecisionPoints >= 4);
assert.ok(castsU(stats) >= 1);
for (const [level, normalMilestonesCleared] of [[29, 0], [60, 0], [60, 5]]) {
  Object.assign(v41.getSession().build, { level, normalMilestonesCleared });
  assert.equal(core.computeBuildFingerprintV44(v41.getSession(), 'balanced'), fp);
  assert.deepEqual(snapshot(), stats);
}
w.activeAction = null;
w.build = { ...heroBuild, level: 65, secondaryPoints: { ...heroBuild.secondaryPoints, inh: 5 },
  secondary: { kind: 'dual_class', secondaryClassId: 'c3_astromancer', secondaryMasteryId: '3B', inheritanceChoiceId: '3b_inh_gravity', transmutationChannels: [] } };
w.cooldownEndFrames[pm6C.slots.T.skillId] = 0;
c.queuedManualSkill = 'curse_lr';
core.stepCommittedActionV4(live, c, chronicle, slot, {}, { skills: { curse_lr: { name: '原战术技' } } });
assert.equal(w.activeAction?.skillId, '3b_inh_gravity');
assert.equal(c.hero.skillName, '引力牵制');
console.log('[PASS] test_v48_17 telemetry continuity, 6C instant summon and U unlock');
