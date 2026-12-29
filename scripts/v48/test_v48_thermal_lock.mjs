import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';
import { buildCanonicalHeroBuild } from '../v41/balance_loadout_presets.mjs';

const { api, cleanup } = loadCoreSimBundleV43(`export * from './src/core-sim/v4/hostSession/manualSkillPreemptV43';`);
try {
  const pm = api.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries.find(p => p.masteryId === '3A');
  const skillId = pm.slots.T.skillId;
  for (const host of [true, false]) {
    for (const inherited of [false, true]) {
      const build = buildCanonicalHeroBuild(api, pm, 'R', 75);
      if (inherited) {
        build.secondary = { kind: 'dual_class', secondaryClassId: 'c7_ranger', secondaryMasteryId: '7A',
          inheritanceChoiceId: '7a_inh_skirmish_step', transmutationChannels: [] };
        build.secondaryPoints.inh = 5;
      }
      const w = api.createInitialBattleWorldV4({ build, rng: api.createRngStreamsV4(2),
        enemies: [{ id: 'A', x: 2, y: 0, life: 1e6, maxLife: 1e6, ailments: [], deathSettled: false }] });
      w.hero.v41DefenseWired = true;
      w.hero.overheatLockoutEndFrame = 3;
      w.cooldownEndFrames[pm.slots.U.skillId] = 100; // Auto deploys an orbit before the tactic when U is ready.
      const before = w.hero.mana;
      const manual = { queuedManualSkill: 'curse_lr', tick: 0 };
      assert.equal(api.prepareManualSkillPreemptionBeforeStepV43(w, manual), inherited ? null : 'T');
      const step = () => api.stepFrameV4(w, host ? { choose: ready => ready('T') ? { slot: 'T', multiplier: 1 } : null } : {});
      step();
      if (!inherited) {
        assert.equal(w.hero.overheatLockoutEndFrame, w.frame, 'native trim should clear heat lock');
        assert.equal(w.cooldownEndFrames[skillId] - w.frame, 135);
        continue;
      }
      assert.equal(w.hero.mana, before, 'a replacement cannot spend mana during thermal lock');
      assert.equal(w.cooldownEndFrames[skillId] ?? 0, 0);
      step();
      step();
      assert.equal(w.frame, 3);
      assert.equal(w.hero.mana, before - 10, 'inherited skill available as soon as lock ends');
      assert.ok(w.cooldownEndFrames[skillId] > w.frame);
    }
  }
  console.log('PASS 3A-R thermal lock: native and inherited T, host and auto');
} finally { cleanup(); }
