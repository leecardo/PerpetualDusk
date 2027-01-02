#!/usr/bin/env node
/**
 * PerpetualDusk v4.9.1 · Reproducible Combat & Belt Matrix Collector (M00–M07)
 * Supports live baseline (`production`) and test-only candidate ablations without polluting game switches.
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { buildSurvivalHeroAndSlotV46 } from '../v46/_m07Wt0LoadoutHelpersV46.mjs';
import {
  combatSeedsV491,
  resolveTemplateLoadoutV491,
  verifyV491LoadoutTemplates,
} from './v491_m00_fixtures.mjs';

function instrumentCombatTrial({ path }) {
  let s = readFileSync(path, 'utf8');
  const patch = (from, to) => {
    assert.equal(s.split(from).length, 2, `Expected single hook ${from} in ${path}`);
    s = s.replace(from, to);
  };
  if (path.endsWith('shellLiveCombatDriverV4.ts')) {
    patch(
      'dispatchOnlineWaveSettlementV42(chronicle, sess, sl, plan,',
      'audit.onClear?.(waveInput); if (false) dispatchOnlineWaveSettlementV42(chronicle, sess, sl, plan,',
    );
  } else if (path.endsWith('liveSessionTelemetryHostV44.ts')) {
    const fp = 'computeBuildFingerprintV44(v41.getSession(), gambitPreset)';
    patch(fp, `(audit.fp ??= ${fp})`);
  } else if (path.endsWith('shellBeltPotionsV4.ts')) {
    patch('if (!belt || waves.length', 'if (audit.refill?.(belt, waves[0])) return; if (!belt || waves.length');
    patch(
      'const isAutoMerc = automatic && who === \'merc\';',
      'const isAutoMerc = automatic && who === \'merc\' && !audit.customMercMode;',
    );
    patch(
      'const kind = applicable.find(k => (c?.belt?.[k] ?? 0) > minRequired);',
      'const kind = audit.pickBottle ? audit.pickBottle(c, who, applicable, automatic, minRequired) : applicable.find(k => (c?.belt?.[k] ?? 0) > minRequired);',
    );
    patch('c.belt[kind] -= 1;', 'audit.onUse?.(c, who, kind, automatic); c.belt[kind] -= 1;');
    const rawHeal = 'Math.round(target.hp + target.maxHp * ratio * poisonPenalty)';
    patch(rawHeal, `audit.onHeal ? audit.onHeal(${rawHeal}, target) : ${rawHeal}`);
  }
  return { contents: s, loader: 'ts' };
}

export async function loadCombatTrialBundleV491() {
  const dir = mkdtempSync(resolve(tmpdir(), 'v491-combat-'));
  const outfile = resolve(dir, 'trial.cjs');
  try {
    await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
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
        `,
      },
      outfile, bundle: true, platform: 'node', format: 'cjs', target: 'es2022',
      banner: { js: 'const audit = {};' },
      alias: { 'virtual:perpetual-dusk-inline-sprites': resolve('scripts/v41/stub_sprites.mjs') },
      plugins: [{
        name: 'v491-combat-trial',
        setup(b) {
          b.onLoad({ filter: /shell(LiveCombatDriver|BeltPotions)V4\.ts$|liveSessionTelemetryHostV44\.ts$/ }, instrumentCombatTrial);
        },
      }],
    });
    return (await import(outfile)).default;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function resolveSupplyInterval(policy, difficulty) {
  if (policy === 'interval_345') return difficulty === 'normal' ? 3 : difficulty === 'nightmare' ? 4 : 5;
  if (policy === 'interval_4') return 4;
  if (policy === 'interval_3') return 3;
  return 0;
}

function configureTrialProbe(m, policy, mercMode) {
  const state = {
    fp: null, cleared: 0, remainder: 0, mercNextAutoTick: -1,
    hero: 0, merc: 0, heal: 0, mana: 0, rejuv: 0, failedUses: 0,
    hpEffective: 0, hpOverflow: 0, dryWaves: 0, blueDryWaves: 0, firstDryWave: null,
  };
  const mercCd = mercMode === 'P2' ? 75 : mercMode === 'P3' ? 100 : 0;
  const restrictMerc = mercMode === 'P1' || mercMode === 'P2' || mercMode === 'P3';

  m.probe.fp = null;
  m.probe.customMercMode = mercMode !== 'production';
  m.probe.pickBottle = (c, who, applicable, automatic, minRequired) => {
    if (!m.probe.customMercMode) {
      const hit = applicable.find((k) => (c?.belt?.[k] ?? 0) > minRequired);
      if (!hit) state.failedUses += 1;
      return hit;
    }
    let list = applicable;
    if (automatic && who === 'merc' && restrictMerc) {
      if (mercCd > 0 && (c.tick ?? 0) < state.mercNextAutoTick) return undefined;
      list = applicable.filter((k) => k === 'heal' && (c?.belt?.heal ?? 0) > 1);
    }
    const found = list.find((k) => (c?.belt?.[k] ?? 0) > 0);
    if (!found) state.failedUses += 1;
    return found;
  };
  m.probe.onUse = (c, who, kind, automatic) => {
    state[who] += 1;
    state[kind] += 1;
    if (automatic && who === 'merc' && mercCd > 0) state.mercNextAutoTick = (c.tick ?? 0) + mercCd;
  };
  m.probe.onHeal = (raw, target) => {
    state.hpEffective += Math.max(0, Math.min(target.maxHp, raw) - target.hp);
    state.hpOverflow += Math.max(0, raw - target.maxHp);
    return raw;
  };
  m.probe.onClear = () => {
    state.cleared += 1;
    if (m.Game?.combat) m.Game.combat._awaitingWaveClearSettle = false;
  };
  m.probe.refill = (belt, wave) => {
    const curWave = state.cleared + 1;
    if (!belt.heal && !belt.rejuv) {
      state.dryWaves += 1;
      if (state.firstDryWave === null) state.firstDryWave = curWave;
    }
    if (!belt.mana) state.blueDryWaves += 1;
    if (policy === 'production') return false;
    if (policy === 'legacy_490') {
      if (wave?.isBossWave) { belt.heal = belt.mana = belt.rejuv = 4; return true; }
      const elite = (wave?.killedEliteCount || 0) > 0 && (wave?.difficulty !== 'hell' || (wave?.tormentTier || 0) > 0);
      belt.heal = Math.min(4, belt.heal + (elite ? 2 : 1));
      belt.mana = Math.min(4, belt.mana + 2);
      if (elite) belt.rejuv = Math.min(4, belt.rejuv + 1);
      return true;
    }
    const n = resolveSupplyInterval(policy, wave?.difficulty || 'hell');
    assert.ok(n > 0, `Unknown supply policy: ${policy}`);
    const total = state.remainder + 1;
    const grants = Math.floor(total / n);
    state.remainder = total % n;
    if (grants > 0) {
      belt.heal = Math.min(4, belt.heal + grants);
      belt.mana = Math.min(4, belt.mana + grants);
    }
    return true;
  };
  return state;
}

function makeTrialNode(m, slot, opts) {
  if (opts.isExpeditionBoss || opts.expeditionNode) {
    slot.battleTrackMode = 'expedition';
    const node = opts.isExpeditionBoss
      ? { nodeId: `d${opts.bossDepth ?? 15}_boss`, act: opts.bossAct ?? 5, depth: opts.bossDepth ?? 15, lvl: opts.bossAreaLvl ?? opts.level, type: 'boss', name: opts.bossName ?? '守关魔神' }
      : opts.expeditionNode;
    slot.currentNodeId = node.nodeId;
    return node;
  }
  const wpDef = m.getWaypointByIdV42(opts.wpId);
  return { isDirectWaypoint: true, waypointId: opts.wpId, type: 'waypoint', name: wpDef?.name || opts.wpId, act: wpDef?.act || 3, lvl: opts.level };
}

export function runSingleCombatTrialV491(m, pm, branch, seed, group, opts = {}) {
  const level = opts.level ?? (group === 'graduate' ? 85 : 80);
  const difficulty = opts.difficulty ?? 'hell';
  const tormentTier = opts.tormentTier ?? 0;
  const wpId = opts.wpId ?? 'wp_a3_travincal';
  const targetWaves = opts.targetWaves ?? 15;
  const maxFrames = opts.maxFrames ?? targetWaves * 1200;
  const { build, slot, meta } = buildSurvivalHeroAndSlotV46(m, pm, branch, level, difficulty, wpId, tormentTier);
  const loadout = resolveTemplateLoadoutV491(m, pm, branch, level, difficulty, group);
  const initialSession = {
    ...m.createFreshPioneerSessionV41({
      accountId: 'v491_audit', slotId: `v491_${pm.masteryId}_${branch}_${group}`,
      domain: opts.hardcore ? 'expert' : 'normal', heroName: `V491_${pm.masteryId}`, build,
    }),
    difficulty, equippedBySlot: loadout.equippedBySlot, mercEquippedBySlot: loadout.mercEquippedBySlot, relicSatchel: loadout.relicSatchel,
  };
  if (opts.hardcore) slot.realm = 'hardcore';
  const v41 = new m.V41LiveSession({ initialSession, catalog: m.FORMAL_CATALOG_V41 });
  m.registerActiveV41SessionForHostV4(v41);
  m.bindV41SessionAccessorForLiveWorldV4(() => v41);
  m.Game.playersCount = 1;
  m.Game.speedMult = 1;
  m.Game.paused = false;
  const gp = slot.gambitPreset || 'balanced';
  m.Game.gambitPreset = gp;
  m.Game.gambits = m.buildDefaultGambitsForMastery(meta.primaryMastery, Boolean(opts.hardcore), gp);
  m.Stage7Runtime.initStage7();

  const pState = configureTrialProbe(m, opts.policy ?? 'production', opts.mercMode ?? 'production');
  let fullHpOneShot = false, heroIncomingDmg = 0, invReason = null;
  const initBelt = opts.initialBelt ? { ...opts.initialBelt } : { rejuv: 4, heal: 4, mana: 4 };
  const c = m.Game.combat = {
    tick: 0, _v46PotionsConsumed: 0, belt: initBelt, enemies: [], recentDmgWindow: [], defenseEvents: [],
    hero: { hp: 300, maxHp: 300, mana: 150, maxMana: 150, mp: 150, maxMp: 150, state: 'idle', skillName: '', elapsed: 0, totalF: 10, absorbShield: 0 },
    merc: { hp: 400, maxHp: 400, reviveTicks: 0, elapsed: 0, totalF: 12 },
    _v46HitObserver: ({ lost, hpBefore, hpAfter, damageSourceKind }) => {
      heroIncomingDmg += lost;
      if (damageSourceKind !== 'dot' && hpBefore >= Math.max(1, c.hero.maxHp) * 0.99 && hpAfter <= 0) fullHpOneShot = true;
    },
  };
  const activeNode = makeTrialNode(m, slot, { ...opts, wpId, level });
  const chronicle = {
    initialized: true, hasActiveCharacter: () => true, getActiveSlot: () => slot, getCurrentDagNode: () => activeNode,
    syncDagToLegacyMapNodes: () => {}, syncLedgerScopesAndSave: () => {}, isTerrorZoneUnlockedForSlot: () => false,
    invalidateOfflineQualification: (r) => { if (!invReason) invReason = r; }, settleDefeat: () => { invReason = 'defeat'; },
  };
  const runtime = new m.V4LiveRuntimeSession({ accountId: 'v491_audit', port: null });
  runtime.syncFromShellSlot(slot); runtime.getLiveWorld().rng = m.createRngStreamsV4(seed); runtime.syncLoadoutToLiveWorld();
  m.bindShellLiveActionHostV4(chronicle, () => runtime); m.spawnZoneWaveV4(chronicle, runtime);
  const h0 = m.getHeroAggregatedStats(), w0 = runtime.getLiveWorld();
  w0.hero.life = w0.hero.maxLife = c.hero.hp = c.hero.maxHp = Math.round(h0.maxHp);
  w0.hero.mana = w0.hero.maxMana = c.hero.mana = c.hero.mp = c.hero.maxMana = Math.round(h0.maxMana);
  c.merc.hp = c.merc.maxHp = Math.round(m.getMercAggregatedStats().maxHp);

  let wavesCleared = 0, prevRef = c.enemies, frames = 0, mercAliveFrames = 0, mercDownEvents = 0, mercWasAlive = true;
  while (frames < maxFrames && wavesCleared < targetWaves && !invReason) {
    slot.level = level; slot.xp = 0;
    if (opts.isExpeditionBoss) slot.currentNodeId = activeNode.nodeId;
    if (v41.getSession().inventory.length > 20) v41.getSession().inventory.length = 0;
    if (c.merc.hp > 0) mercAliveFrames += 1; else if (mercWasAlive) mercDownEvents += 1;
    mercWasAlive = c.merc.hp > 0;
    m.stepLiveCombatTickV4(chronicle, runtime); frames += 1;
    if (invReason) break;
    if (pState.cleared > wavesCleared) { wavesCleared = pState.cleared; prevRef = c.enemies; }
    else if (c.enemies !== prevRef && (c.enemies.length > 0 || opts.isExpeditionBoss)) { wavesCleared += 1; prevRef = c.enemies; }
  }
  const outcome = !invReason && wavesCleared >= targetWaves ? 'win' : (invReason || 'timeout');
  return {
    seed, outcome, wavesCleared, stopWave: outcome === 'win' ? null : Math.min(targetWaves, wavesCleared + 1),
    frames, fullHpOneShot, heroPots: pState.hero, mercPots: pState.merc,
    heal: pState.heal, mana: pState.mana, rejuv: pState.rejuv, failedUses: pState.failedUses,
    hpEffective: pState.hpEffective, hpOverflow: pState.hpOverflow,
    dry: pState.dryWaves > 0, blueDry: pState.blueDryWaves > 0, firstDryWave: pState.firstDryWave,
    mercDownEvents, mercAlivePct: frames > 0 ? +((mercAliveFrames / frames) * 100).toFixed(1) : 100,
    heroIncomingDmg: Math.round(heroIncomingDmg), beltEnd: [c.belt.heal, c.belt.mana, c.belt.rejuv],
  };
}

export function runBranchBatchV491(m, pm, branch, seeds, group, opts = {}) {
  const agg = {
    id: `${pm.masteryId}-${branch}`, group, policy: opts.policy ?? 'production', mercMode: opts.mercMode ?? 'production',
    difficulty: opts.difficulty ?? 'hell', tier: opts.tormentTier ?? 0, wpId: opts.wpId ?? 'wp_a3_travincal',
    isExpeditionBoss: Boolean(opts.isExpeditionBoss), targetWaves: opts.targetWaves ?? 15, n: seeds.length,
    win: 0, defeat: 0, retreat: 0, timeout: 0, oneShot: 0,
    heroPots: 0, mercPots: 0, heal: 0, mana: 0, rejuv: 0, failedUses: 0,
    dry: 0, blueDry: 0, mercDowns: 0, heroIncomingDmg: 0, firstDryWaves: [], stopWaves: {},
  };
  for (const seed of seeds) {
    const r = runSingleCombatTrialV491(m, pm, branch, seed, group, opts);
    if (r.outcome === 'win') agg.win += 1;
    else if (r.outcome === 'defeat') agg.defeat += 1;
    else if (r.outcome === 'retreat') agg.retreat += 1;
    else agg.timeout += 1;
    if (r.stopWave !== null) agg.stopWaves[r.stopWave] = (agg.stopWaves[r.stopWave] || 0) + 1;
    if (r.firstDryWave !== null) agg.firstDryWaves.push(r.firstDryWave);
    agg.oneShot += Number(r.fullHpOneShot);
    agg.heroPots += r.heroPots; agg.mercPots += r.mercPots;
    agg.heal += r.heal; agg.mana += r.mana; agg.rejuv += r.rejuv; agg.failedUses += r.failedUses;
    agg.dry += Number(r.dry); agg.blueDry += Number(r.blueDry);
    agg.mercDowns += r.mercDownEvents; agg.heroIncomingDmg += r.heroIncomingDmg;
  }
  return agg;
}

function parseCli(argv) {
  const get = (k, d) => {
    const hit = argv.find((a) => a.startsWith(`${k}=`));
    return hit ? hit.slice(k.length + 1) : d;
  };
  return {
    ids: get('--ids', ''),
    seeds: Number(get('--seeds', '10')),
    waves: Number(get('--waves', '15')),
    groups: get('--groups', 'legacy_compliant,legacy_deficit').split(',').filter(Boolean),
    policies: get('--policies', 'production').split(',').filter(Boolean),
    mercModes: get('--merc', 'production').split(',').filter(Boolean),
    tiers: get('--tiers', '0').split(',').map(Number),
    difficulty: get('--difficulty', 'hell'),
    levelOverride: get('--level', '') === '' ? null : Number(get('--level', '')),
    initBelt: get('--init-belt', '') ? get('--init-belt', '').split(',').map(Number) : null,
    wpId: get('--wp', 'wp_a3_travincal'),
    bossAct: Number(get('--boss-act', '0')),
    hardcore: argv.includes('--hardcore'),
    holdout: argv.includes('--holdout'),
    shard: get('--shard', '') === '' ? null : Number(get('--shard', '')),
    out: get('--out', ''),
  };
}

function runRouteConfigs(m, pm, branch, cfg, seeds, commit, rows) {
  const combos = [];
  for (const tier of cfg.tiers) {
    for (const policy of cfg.policies) {
      for (const mercMode of cfg.mercModes) {
        for (const group of cfg.groups) combos.push({ tier, policy, mercMode, group });
      }
    }
  }
  for (const { tier, policy, mercMode, group } of combos) {
    const defaultLvl = cfg.difficulty === 'normal' ? 34 : cfg.difficulty === 'nightmare' ? 59 : (tier > 0 ? 85 : 80);
    const level = cfg.levelOverride ?? (group === 'graduate' && cfg.difficulty === 'hell' ? 85 : defaultLvl);
    const initBelt = cfg.initBelt ? { heal: cfg.initBelt[0], mana: cfg.initBelt[1], rejuv: cfg.initBelt[2] } : undefined;
    const row = runBranchBatchV491(m, pm, branch, seeds, group, {
      difficulty: cfg.difficulty, level,
      tormentTier: cfg.difficulty === 'hell' ? tier : 0, wpId: cfg.wpId, targetWaves: cfg.waves,
      policy, mercMode, hardcore: cfg.hardcore, initialBelt: initBelt,
      isExpeditionBoss: cfg.bossAct > 0, bossAct: cfg.bossAct || 5,
      bossDepth: (cfg.bossAct || 5) * 3, bossAreaLvl: cfg.levelOverride ?? (cfg.bossAct === 5 && cfg.difficulty === 'hell' ? 85 : level),
    });
    const enriched = { commit, node: process.version, ...row };
    rows.push(enriched);
    console.log(JSON.stringify(enriched));
  }
}

async function main() {
  const cfg = parseCli(process.argv.slice(2));
  const m = await loadCombatTrialBundleV491();
  verifyV491LoadoutTemplates(m);
  const commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  const seeds = combatSeedsV491(cfg.seeds, cfg.holdout);
  const idFilter = cfg.ids ? new RegExp(`^(?:${cfg.ids})$`) : null;
  const rows = [];
  let idx = 0;
  for (const pm of m.V4_PRIMARY_MASTERIES) {
    for (const branch of ['L', 'R']) {
      const routeId = `${pm.masteryId}-${branch}`;
      const myIdx = idx++;
      if (cfg.shard !== null && myIdx % 4 !== cfg.shard) continue;
      if (idFilter && !idFilter.test(routeId)) continue;
      runRouteConfigs(m, pm, branch, cfg, seeds, commit, rows);
    }
  }
  if (cfg.out) writeFileSync(cfg.out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
