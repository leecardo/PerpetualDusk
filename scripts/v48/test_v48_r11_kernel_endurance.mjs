import assert from 'node:assert/strict';
import { loadCoreSimBundleV43 } from '../v43/_auditHelpersV43.mjs';

function runLongIdleKernelEndurance() {
  const { api: m, cleanup } = loadCoreSimBundleV43();
  try {
    const pm = m.V4_PRIMARY_MASTERIES.find((x) => x.masteryId === '6A');
    const build = {
      level: 85, normalMilestonesCleared: 5, primaryClassId: pm.classId, primaryMasteryId: '6A',
      primaryPoints: { P: 20, Q: 20, T: 15, U: 15 }, branchChoice: 'R',
      secondary: { kind: 'none', transmutationChannels: [] }, secondaryPoints: { r: 0, t: 0, inh: 0, k: 0 },
      allocatedAttributes: { str: 120, dex: 180, vit: 180, ene: 120 }, activeSlotReplacements: [],
    };
    const mkWorld = (seed) => m.createInitialBattleWorldV4({
      build, rng: m.createRngStreamsV4(seed),
      enemies: Array.from({ length: 4 }, (_, i) => ({
        id: `e_${i}`, name: `Mob${i}`, level: 85, x: 4 + i * 1.4, y: 0,
        life: 6000, maxLife: 6000, resistances: [20, 20, 20, 20, 20, 20],
        isElite: i === 0, isBoss: false, ailments: [], deathSettled: false,
      })),
    });
    const w = mkWorld(481101);
    let maxLedger = 0, maxContention = 0, maxProj = 0, maxBatches = 0, maxPersist = 0;
    const t0 = performance.now();
    const waves = 24 * 3600 * 25 / 200;
    for (let wave = 0; wave < waves; wave++) {
      for (const e of w.enemies) { e.life = e.maxLife; e.ailments = []; e.deathSettled = false; }
      w.hero.life = w.hero.maxLife;
      w.hero.mana = w.hero.maxMana;
      for (let f = 0; f < 200; f++) m.stepFrameV4(w, { emitStageProjection: false, shellEffects: { hits: [] } });
      assert.ok(w.terminationsLog.length <= 128);
      maxLedger = Math.max(maxLedger, w.resourceLedger.length);
      maxContention = Math.max(maxContention, w.contentionHistory.length);
      maxProj = Math.max(maxProj, w.projectiles.length);
      maxBatches = Math.max(maxBatches, Object.keys(w.projectileBatches).length);
      maxPersist = Math.max(maxPersist, w.persistentObjects.length);
    }
    const ms = Math.round(performance.now() - t0);
    assert.ok(maxLedger <= 64 && maxContention <= 128 && maxBatches <= 64 && maxPersist <= 32);
    const d1 = mkWorld(481102), d2 = mkWorld(481102);
    for (let f = 0; f < 300; f++) {
      m.stepFrameV4(d1, { emitStageProjection: false });
      m.stepFrameV4(d2, { emitStageProjection: false });
    }
    assert.equal(m.hashBattleWorldStateV4(d1), m.hashBattleWorldStateV4(d2));
    assert.equal(w.frame, 2160000);
    return { waves, frames: w.frame, ms, maxLedger, maxContention, maxProj, maxBatches, maxPersist };
  } finally { cleanup(); }
}

console.log('PASS: R11 kernel endurance', runLongIdleKernelEndurance());
