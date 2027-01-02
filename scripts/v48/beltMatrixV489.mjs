// Run from the repo root. JSONL totals and reproduction commands: docs/v4.8/V489_BELT_MATRIX.md
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { runSingle15WaveTrialV46, verifyPairedLoadoutPreflightV46 } from '../v46/_m07Wt0LoadoutHelpersV46.mjs';

// Instrument only the trial bundle. Fail closed if the live hooks move.
function instrument({ path }) {
  let contents = readFileSync(path, 'utf8');
  function patch(from, to) {
    assert.equal(contents.split(from).length, 2, `Expected one ${from} in ${path}`);
    contents = contents.replace(from, to);
  }
  if (path.endsWith('shellLiveCombatDriverV4.ts')) {
    // Skip storage dispatch (the mock has no CAS); keep the real next-wave plan and spawn.
    patch('dispatchOnlineWaveSettlementV42(chronicle, sess, sl, plan,', 'audit.clear(waveInput); if (false) dispatchOnlineWaveSettlementV42(chronicle, sess, sl, plan,');
  } else if (path.endsWith('liveSessionTelemetryHostV44.ts')) {
    // The paired loadout and gambits never change within a trial.
    const fingerprint = 'computeBuildFingerprintV44(v41.getSession(), gambitPreset)';
    patch(fingerprint, `(audit.fingerprint ??= ${fingerprint})`);
  } else {
    patch('if (!belt || waves.length', 'if (audit.refill(belt, waves[0])) return; if (!belt || waves.length');
    patch('c.belt[kind] -= 1;', 'audit.use(who, kind); c.belt[kind] -= 1;');
    const raw = 'Math.round(target.hp + target.maxHp * ratio * poisonPenalty)';
    patch(raw, `audit.heal(${raw}, target)`);
    patch('const tick = c.tick ?? 0;', `const tick = c.tick ?? 0;
      if (kind === 'heal' && audit.cooldown && tick - target.lastRed < 50) return {ok:false, reason:'cooldown'};`);
    patch('SoundFx.potionGulp();', `if (kind === 'heal') target.lastRed = tick; SoundFx.potionGulp();`);
  }
  return { contents, loader: 'ts' };
}

async function loadTrial() {
  const dir = mkdtempSync(resolve(tmpdir(), 'belt489-'));
  const outfile = resolve(dir, 'trial.cjs');
  try {
    await build({
      stdin: { resolveDir: process.cwd(), contents: `
        export * from './src/core-sim/index';
        export * from './src/core-sim/v4/index';
        export * from './src/core-sim/v4/foundation/rng';
        export * from './src/core-sim/v4/masteries/registry';
        export * from './src/core-sim/v4/itemization/index';
        export * from './src/core-sim/v4/hostSession/waypointAndRealmCatalogV42';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4';
        export * from './src/core-sim/v4/hostSession/shellRuntimeFacadeV4';
        export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4';
        export const probe = audit;
      ` },
      outfile, bundle: true, platform: 'node', format: 'cjs', target: 'es2022',
      banner: { js: 'const audit = {};' },
      alias: { 'virtual:perpetual-dusk-inline-sprites': resolve('scripts/v41/stub_sprites.mjs') },
      plugins: [{ name: 'belt-trial', setup(b) {
        b.onLoad({ filter: /shell(LiveCombatDriver|BeltPotions)V4\.ts$|liveSessionTelemetryHostV44\.ts$/ }, instrument);
      } }],
    });
    return (await import(outfile)).default;
  } finally { rmSync(dir, { recursive: true }); }
}

function budget(policy, wave, ordinal) {
  const boss = wave.isBossWave, elite = wave.killedEliteCount > 0;
  const fifth = Number(ordinal % 5 === 0);
  switch (policy) {
    case 'live': return boss ? [4, 4] : elite ? [2, 1] : [1, 0];
    case 'user': return boss ? [4, 4] : [Number(elite || ordinal % 2 === 0), 0];
    case 'boss': return boss ? [4, 4] : [1, 0];
    case 'cycle': case 'cooldown': return [fifth, fifth];
    case 'four': return [Number(ordinal % 4 === 0), Number(boss)];
    case 'steady': return [1, fifth];
    case 'equal': return [1, 1];
    default: throw Error(`Unknown policy: ${policy}`);
  }
}

const m = await loadTrial();
verifyPairedLoadoutPreflightV46(m);
const smoke = process.argv.includes('--smoke');
const gate = process.argv.includes('--gate');
const n = smoke ? 1 : gate ? 100 : Number(process.env.SEEDS || 100);
const policies = smoke ? ['production'] : gate ? ['live', 'production'] : (process.env.POLICIES || 'live,cycle,steady,equal,production').split(',');
const targetWaves = smoke || gate ? 15 : Number(process.env.WAVES || 15);
const expedition = !smoke && !gate && process.env.EXPEDITION === '1';
const seeds = Array.from({ length: n }, (_, i) => (0x20264600 + i * 0x9e37) >>> 0);
assert.ok(n > 0 && new Set(seeds).size === n && Number.isInteger(targetWaves) && targetWaves > 0);

function run(pm, branch, tier, group, policy) {
  const level = tier ? 85 : 80;
  const row = {
    id: `${pm.masteryId}-${branch}`, tier, group, policy, n, targetWaves, expedition,
    win: 0, hero: 0, merc: 0, heal: 0, rejuv: 0, mana: 0, hp: 0, overflow: 0,
    dry: 0, blueDry: 0, remaining: [0, 0, 0], deaths: {}, reasons: {}, oneShot: 0,
  };
  for (const seed of seeds) {
    let cleared = 0, dry = false, blueDry = false, uses = 0, refills = 0;
    Object.assign(m.probe, {
      fingerprint: null, cooldown: policy === 'cooldown',
      use(who, kind) { row[who]++; row[kind]++; uses++; },
      heal(raw, t) {
        row.hp += Math.min(t.maxHp, raw) - t.hp;
        row.overflow += Math.max(0, raw - t.maxHp);
        return raw;
      },
      clear(w) {
        assert.equal(w.tormentTier, tier);
        assert.equal(w.difficulty, 'hell');
        if (expedition) {
          assert.equal(w.sourceKind, 'expedition');
          assert.ok(w.killedEliteCount > 0);
        } else {
          assert.equal(w.waveNumber, cleared % 5 + 1);
          assert.equal(w.cycleIndex, Math.floor(cleared / 5) + 1);
          assert.equal(w.isBossWave, w.waveNumber === 5);
          if (!w.isBossWave) assert.equal(w.killedEliteCount > 0, tier === 3 || w.waveNumber > 1);
        }
        cleared++;
      },
      refill(belt, w) {
        refills++;
        dry ||= !belt.heal && !belt.rejuv;
        blueDry ||= !belt.mana;
        if (policy === 'production') return false;
        const [red, purple] = budget(policy, w, cleared + 1);
        belt.heal = Math.min(4, belt.heal + red);
        belt.rejuv = Math.min(4, belt.rejuv + purple);
        belt.mana = w.isBossWave ? 4 : Math.min(4, belt.mana + 2);
        return true;
      },
    });
    const r = runSingle15WaveTrialV46(m, pm, branch, seed, group, {
      expeditionNode: expedition ? { nodeId: 'd9_node', act: 3, depth: 9, lvl: level, type: 'battle', name: '远征' } : undefined,
      level, tormentTier: tier, targetWaves, maxFrames: targetWaves * 1200,
    });
    assert.equal(uses, r.potionsUsed);
    assert.equal(refills, cleared);
    assert.equal(r.passed, cleared === targetWaves);
    assert.ok(['none', 'defeat', 'timeout'].includes(r.failReason), r.failReason);
    row.dry += Number(dry);
    row.blueDry += Number(blueDry);
    row.oneShot += Number(r.fullHpOneShot);
    if (r.passed) {
      row.win++;
      for (const [j, k] of ['heal', 'mana', 'rejuv'].entries()) row.remaining[j] += m.Game.combat.belt[k];
    } else {
      if (r.failReason === 'defeat') row.deaths[r.deathWave] = (row.deaths[r.deathWave] || 0) + 1;
      row.reasons[r.failReason] = (row.reasons[r.failReason] || 0) + 1;
    }
  }
  if (!smoke) console.log(JSON.stringify(row));
  return row;
}

const ids = new Set();
const shard = process.argv.indexOf('--shard');
const part = shard < 0 ? null : Number(process.argv[shard + 1]);
assert.ok(part === null || [0, 1, 2, 3].includes(part));
assert.ok(!smoke || (!gate && part === null));
function assertGateTierResult(id, tier, results) {
  const [good, poor] = results.production;
  assert.equal(good.oneShot, 0, id);
  if (tier === 3) {
    if (process.argv.includes('--legacy-v489')) {
      for (const [i, old] of results.live.entries()) assert.deepEqual(results.production[i], { ...old, policy: 'production' }, id);
    } else {
      assert.ok(poor.win <= good.win, `${id} WT3 deficit must not exceed legacy compliant`);
    }
    return;
  }
  assert.ok(good.win - poor.win >= 25, `${id} WT0 gap below 25pp`);
  if (id === '6A-R') {
    assert.ok(good.win >= Math.max(28, results.live[0].win));
    assert.equal(good.reasons.defeat ?? 0, 0);
  } else assert.ok(good.win >= 95, `${id} WT0 compliant below 95%`);
}

for (const pm of m.V4_PRIMARY_MASTERIES) for (const branch of ['L', 'R']) {
  const id = `${pm.masteryId}-${branch}`;
  ids.add(id);
  if (part !== null && (ids.size - 1) % 4 !== part) continue;
  if (smoke && !['2A-R', '5A-R'].includes(id)) continue;
  if (!gate && !smoke && process.env.ID && !id.match(process.env.ID)) continue;
  for (const tier of [0, 3]) {
    const results = {};
    for (const policy of policies) {
      results[policy] = ['compliant', 'deficit'].map(group => run(pm, branch, tier, group, policy));
    }
    if (smoke) {
      assert.equal(tier > 0 || results.production[0].win === 1, true, id);
      assert.equal(results.production[1].win, 0, id);
      assert.equal(results.production[0].oneShot, 0);
    }
    if (gate) assertGateTierResult(id, tier, results);
  }
}
assert.equal(ids.size, 42);
