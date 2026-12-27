/**
 * PerpetualDusk V4.1.0.19 · Live Combat & Economy Simulation Core
 * Runs exact formal V41LiveSession + V4LiveRuntimeSession + stepLiveCombatTickV4 with zero mocked math.
 */

import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildCanonicalHeroBuild,
  buildShellSlotForMastery,
  buildTierLoadoutForMastery,
  getMasteryUiMeta,
} from './balance_loadout_presets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

export const BALANCE_SEEDS = Object.freeze([0x20261219, 0x20261220, 0x20261221]);

let _cachedMod = null;

export async function loadBalanceCoreModule(isolationKey = '') {
  if (_cachedMod && !isolationKey) return _cachedMod;
  const bundle = await build({
    stdin: {
      resolveDir: ROOT,
      contents: `
        export * from './src/core-sim/index.ts';
        export * from './src/core-sim/v4/itemization/index.ts';
        export * from './src/core-sim/v4/itemization/stashAndCombatIntentsV41.ts';
        export * from './src/core-sim/v4/itemization/combatEffectsV41.ts';
        export * from './src/core-sim/v4/itemization/loadoutCapsAndCarriersV43.ts';
        export * from './src/core-sim/v4/hostSession/v41CarrierAndSoftCurveProjectionV43.ts';
        export * from './src/core-sim/v4/masteries/secondaryAndKeystone/secondaryRuntimeBridge.ts';
        export * from './src/core-sim/v4/masteries/secondaryAndKeystone/secondaryInheritanceRuntime.ts';
        export * from './src/core-sim/v4/runtime/summonSyncV43.ts';
        export * from './src/core-sim/v4/runtime/decisionProbeV48.ts';
        export { drainTriggerQueueV4 } from './src/core-sim/v4/runtime/frameAilmentAndDefenseV43.ts';
        export { RealStageBridge } from './src/render-stage/stageBridge.ts';
        export * from './src/core-sim/v4/compiler/buildCompiler.ts';
        export * from './src/core-sim/v4/compiler/equipmentEligibility.ts';
        export * from './src/core-sim/v4/hostSession/shellLiveCombatDriverV4.ts';
        export * from './src/core-sim/v4/hostSession/shellLiveDefenseAndPotionsV4.ts';
        export * from './src/core-sim/v4/hostSession/shellLiveActionsV4.ts';
        export * from './src/core-sim/v4/hostSession/v41SingleSourceBridgeV4.ts';
        export * from './src/core-sim/v4/hostSession/v4LiveSession.ts';
        export * from './src/core-sim/v4/hostSession/campfireProfilesV4.ts';
        export * from './src/core-sim/v4/hostSession/shellMasteryProjectionV4.ts';
        export * from './src/core-sim/v4/hostSession/shellStage7And8FacadeV4.ts';
        export * from './src/core-sim/v4/masteries/registry.ts';
        export * from './src/core-sim/v4/validation/cardMatrixValidator.ts';
        export * from './src/core-sim/formulas/statsAndPierce.ts';
        export * from './src/storage-adapter/v41/index.ts';
        export { createV4BackedPlatformStorageAdapter } from './src/storage-adapter/index.ts';
        export { crc32HexV4, tryRestoreRollingBuffersV4 } from './src/core-sim/v4/hostSession/shellArchiveCodecV4.ts';
        export * from './src/core-sim/v4/masteries/tacticalSlotMilestonesV44.ts';
        export * from './src/core-sim/v4/progression/skillPools.ts';
        export * from './src/core-sim/v4/uiProjection/masteryGrowthAndStatusV44.ts';
        export * from './src/core-sim/v4/uiProjection/buildPreviewAndMarginal.ts';
        export * from './src/core-sim/v4/itemization/gemBatchCombineV44.ts';
        export * from './src/core-sim/v4/itemization/runewordReadinessV44.ts';
        export * from './src/core-sim/v4/hostSession/v41BuildSyncHelperV4.ts';
      `,
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    target: 'es2022',
    alias: {
      'virtual:perpetual-dusk-inline-sprites': path.join(ROOT, 'scripts/v41/stub_sprites.mjs'),
    },
  });
  const url = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`;
  if (isolationKey) return import(`${url}#${encodeURIComponent(isolationKey)}`);
  _cachedMod = await import(url);
  return _cachedMod;
}

function createFreshCombatState(m, gambits, gambitPreset) {
  m.HeadlessEventLog.logs.length = 0;
  m.HeadlessEventLog.toasts.length = 0;
  m.Game.playersCount = 1;
  m.Game.speedMult = 1;
  m.Game.paused = false;
  m.Game.gambitPreset = gambitPreset;
  m.Game.gambits = gambits;
  m.Game.combat = {
    tick: 0,
    hero: { hp: 300, maxHp: 300, mana: 150, maxMana: 150, mp: 150, maxMp: 150, state: 'idle', skillName: '', elapsed: 0, totalF: 10, absorbShield: 0 },
    merc: { hp: 400, maxHp: 400, reviveTicks: 0, elapsed: 0, totalF: 12 },
    belt: { rejuv: 4, heal: 4, mana: 4 },
    enemies: [],
    recentDmgWindow: [],
    defenseEvents: [],
    liveTotalDps: 0,
    liveHeroDps: 0,
    liveMercDps: 0,
    mercLeashCd: 0,
  };
  return m.Game.combat;
}

function buildMercGearForTier(m, tier, level) {
  if (tier === 'naked') return {};
  const suf = tier === 'graduation' ? 'eli' : 'exc';
  const mk = (baseId, uid) => {
    const base = m.FORMAL_CATALOG_V41.getBaseById(baseId);
    return {
      itemUid: uid, baseId: base.baseId, tier: base.tier, rarity: 'normal', itemLevel: level,
      maxSockets: base.maxSockets, sockets: [], activeRunewordId: null, remainingFp: base.initialFpMin,
      maxInitialFp: base.initialFpMin, corrupted: false, isNaturalT0: false, naturalT0AffixId: null,
      locked: false, affixes: [], totalGoldInvested: base.vendorBuyGold, totalDustInvested: 0,
      dropSalvageGold: 0, dropSalvageDust: 0,
    };
  };
  return {
    mercWeapon: mk(`v41_base_08_halberd_${suf}`, `merc_wep_${tier}`),
    mercHelm: mk(`v41_base_24_helm_heavy_${suf}`, `merc_helm_${tier}`),
    mercArmor: mk(`v41_base_26_body_armor_${suf}`, `merc_arm_${tier}`),
  };
}

function classifyDamageHits(hits, bucket) {
  for (const h of hits) {
    const d = Math.max(0, Number(h.damage || 0));
    if (d <= 0) continue;
    if (h.source === 'dot') bucket.dot += d;
    else if (h.source === 'companion') bucket.summon += d;
    else if (h.source === 'pulse') bucket.construct += d;
    else if (h.sourceCategoryV48 === 'inheritance_proc' || h.source === 'secondary') bucket.inheritance += d;
    else if (h.source === 'trigger') bucket.gearProc += d;
    else bucket.direct += d;
  }
}

export function createScenarioFixture(m, cfg) {
  const {
    pm, branch, tier, mode, seed,
    level = 75, monsterLevel = 55, difficulty = 'nightmare',
    gambitPreset = 'balanced', realm = 'normal',
    includeSunder = false, sunderElem = null, extraBuild = {}, overrideRelics = null,
    overrideEquipped = null, customResistances = null, legacyM16ShellSlot = false,
  } = cfg;
  const meta = getMasteryUiMeta(pm.masteryId);
  const buildSpec = cfg.checkpoint ? { ...cfg.checkpoint.build, branchChoice: branch } : buildCanonicalHeroBuild(m, pm, branch, level, extraBuild);
  const preset = cfg.checkpoint ?? buildTierLoadoutForMastery(m, pm, tier, buildSpec, { includeSunder, sunderElem });
  const equippedBySlot = overrideEquipped ?? preset.equippedBySlot;
  const relicSatchel = overrideRelics ?? preset.relicSatchel;
  const mercEquippedBySlot = cfg.checkpoint ? {} : buildMercGearForTier(m, tier, level);
  const initialSess = {
    ...m.createFreshPioneerSessionV41({
      accountId: 'bal_audit', slotId: `bal_${pm.masteryId}_${branch}_${tier}`,
      domain: realm === 'hardcore' ? 'expert' : 'normal', heroName: `基准_${pm.masteryId}`, build: buildSpec,
    }),
    difficulty,
    equippedBySlot,
    mercEquippedBySlot,
    ...(relicSatchel ? { relicSatchel } : {}),
  };
  const v41 = new m.V41LiveSession({ initialSession: initialSess, catalog: m.FORMAL_CATALOG_V41 });
  const snap = v41.getCompiledLoadout();
  m.registerActiveV41SessionForHostV4(v41);
  m.bindV41SessionAccessorForLiveWorldV4(() => v41);

  const slot = buildShellSlotForMastery(m, pm, branch, level, difficulty, gambitPreset, realm, legacyM16ShellSlot, cfg.checkpoint && buildSpec);
  // Synthetic benchmark nodes have no waypoint ID; do not silently benchmark the default Crypt.
  slot.battleTrackMode = 'expedition';
  const gambits = m.buildDefaultGambitsForMastery(meta.primaryMastery);
  const c = createFreshCombatState(m, gambits, gambitPreset);

  const node = cfg.checkpoint?.node ?? {
    act: difficulty === 'hell' ? 5 : difficulty === 'nightmare' ? 3 : 2,
    depth: 9,
    lvl: monsterLevel,
    type: mode === 'solo_boss' ? 'boss' : 'combat',
    name: mode === 'solo_boss' ? '基准首领试炼' : '基准群怪试炼',
  };
  if (cfg.checkpoint) {
    slot.currentNodeId = node.nodeId;
    slot.dagNodes = [...cfg.checkpoint.path.map(n => ({ ...n, cleared: true })), node];
    slot.clearedDifficulties = difficulty === 'normal' ? [] : ['normal'];
    slot.unlockedDifficulties = [...slot.clearedDifficulties, difficulty];
  }
  let hcDefeated = false;
  const chronicle = {
    initialized: true,
    hasActiveCharacter: () => true,
    getActiveSlot: () => slot,
    getCurrentDagNode: () => node,
    syncDagToLegacyMapNodes: () => {},
    syncLedgerScopesAndSave: () => {},
    settleDefeat: () => { hcDefeated = true; slot.isFallenHardcore = true; },
    isTerrorZoneUnlockedForSlot: () => false,
  };
  const runtime = new m.V4LiveRuntimeSession({ accountId: 'bal_audit', port: null });
  runtime.syncFromShellSlot(slot);
  runtime.getLiveWorld().rng = m.createRngStreamsV4(seed);
  runtime.syncLoadoutToLiveWorld();
  m.bindShellLiveActionHostV4(chronicle, () => runtime);

  m.spawnZoneWaveV4(chronicle, runtime);
  const w = runtime.getLiveWorld();
  c.hero.hp = c.hero.maxHp;
  c.hero.mana = c.hero.maxMana;
  c.merc.hp = c.merc.maxHp;
  c.merc.reviveTicks = 0;

  if (mode === 'solo_boss') {
    c.enemies = c.enemies.slice(0, 1);
    w.enemies = w.enemies.slice(0, 1);
    if (c.enemies[0]) { c.enemies[0].isBoss = true; c.enemies[0].isElite = false; }
    if (w.enemies[0]) { w.enemies[0].isEliteOrBoss = true; }
  }
  if (customResistances) {
    for (const e of c.enemies) { e.resistances = [...customResistances]; e.rawLightRes = customResistances[3]; }
    for (const e of w.enemies) { e.resistances = [...customResistances]; }
  }
  return {
    v41, snap, slot, c, w, chronicle, runtime, preset,
    getHcDefeated: () => hcDefeated,
  };
}

function summarizeSeedMetrics(mode, frames, wavesCleared, bossKilled, realCleared, dmg, stats, fx) {
  const totalSec = Math.max(0.04, frames / 25);
  const totalDmg = dmg.direct + dmg.dot + dmg.summon + dmg.construct + dmg.gearProc + dmg.inheritance + dmg.merc;
  const pct = (v) => (totalDmg > 0 ? Number(((v / totalDmg) * 100).toFixed(1)) : 0);
  const waveNorm = Math.max(1, wavesCleared);
  return {
    frames,
    seconds: Number(totalSec.toFixed(2)),
    wavesCleared,
    bossKilled: mode === 'solo_boss' ? bossKilled : null,
    realCleared,
    avgWaveFrames: mode === 'waves' ? Number((frames / waveNorm).toFixed(1)) : null,
    avgWaveSec: mode === 'waves' ? Number((totalSec / waveNorm).toFixed(2)) : null,
    ttkFrames: mode === 'solo_boss' ? frames : null,
    ttkSec: mode === 'solo_boss' ? Number(totalSec.toFixed(2)) : null,
    effectiveDps: Number((totalDmg / totalSec).toFixed(1)),
    totalDamage: Math.round(totalDmg),
    damageSharePct: {
      direct: pct(dmg.direct + dmg.inheritance), dot: pct(dmg.dot), summon: pct(dmg.summon + dmg.merc),
      construct: pct(dmg.construct), gearProc: pct(dmg.gearProc),
    },
    damageLedgerSplitPct: {
      direct: pct(dmg.direct), dot: pct(dmg.dot), summon: pct(dmg.summon), merc: pct(dmg.merc),
      construct: pct(dmg.construct), gearProc: pct(dmg.gearProc), inheritance: pct(dmg.inheritance),
    },
    resourceIdleRatePct: Number(((stats.idleFrames / Math.max(1, frames)) * 100).toFixed(1)),
    actionIdleRatePct: Number(((stats.idleFrames / Math.max(1, frames)) * 100).toFixed(2)),
    potionsUsed: stats.potionsUsed,
    potionsPer100Sec: Number(((stats.potionsUsed / totalSec) * 100).toFixed(2)),
    heroDeaths: stats.heroDeaths,
    heroDeathRatePer100Waves: Number(((stats.heroDeaths / waveNorm) * 100).toFixed(1)),
    mercDeaths: stats.mercDeaths,
    mercDeathsPer100Waves: Number(((stats.mercDeaths / waveNorm) * 100).toFixed(1)),
    mercSurvivalRatePct: Number(((stats.mercAliveFrames / Math.max(1, frames)) * 100).toFixed(1)),
    activeSlots: fx.snap.heroWear.activeSlots.length,
    disabledSlots: fx.snap.heroWear.disabledSlots.length,
    mfPct: 50 + Math.round(fx.snap.magicFindPct),
    bareInfo: fx.preset.bareInfo,
    hcDefeated: fx.getHcDefeated(),
  };
}

export function runSingleCombatSeed(m, cfg) {
  const { mode = 'waves', targetWaves = 5, maxFrames = 3000 } = cfg;
  const fx = createScenarioFixture(m, cfg);
  const { c, w, chronicle, runtime } = fx;
  const dmg = { direct: 0, dot: 0, summon: 0, construct: 0, gearProc: 0, inheritance: 0, merc: 0 };
  const stats = { idleFrames: 0, mercAliveFrames: 0, mercDeaths: 0, heroDeaths: 0, potionsUsed: 0 };
  let wavesCleared = 0;
  let bossKilled = false;
  let unearnedAdvance = false;
  const trace = cfg.traceV48 ? { clears: [], resets: [], outcome: 'timeout' } : null;
  const sampleDecision = trace && cfg.attachDecisionTrace?.(m, w, cfg.pm, trace);

  const origStep = runtime.stepLiveFrame.bind(runtime);
  runtime.stepLiveFrame = (emit, owner, choose) => {
    const res = origStep(emit, owner, choose);
    classifyDamageHits(res.effects.hits, dmg);
    if (cfg.checkpoint && trace && !trace.firstHit && res.effects.hits.some(hit => hit.damage > 0)) trace.firstHit = frames + 1;
    return res;
  };

  let prevMercAlive = c.merc.hp > 0;
  let prevBeltSum = c.belt.heal + c.belt.rejuv + c.belt.mana;
  let prevLogLen = m.HeadlessEventLog.logs.length;
  let frames = 0;

  while (frames < maxFrames) {
    const waveRef = c.enemies;
    const preWaveHp = waveRef.reduce((s, e) => s + Math.max(0, e.hp), 0);
    const prevDmgTotal = dmg.direct + dmg.dot + dmg.summon + dmg.construct + dmg.gearProc + dmg.inheritance;
    const prevTick = c.tick;
    const beltBefore = c.belt;
    const hadAction = Boolean(w.activeAction);
    m.stepLiveCombatTickV4(chronicle, runtime);
    frames += 1;
    sampleDecision?.(waveRef !== c.enemies, hadAction);

    const postHeroDmg = (dmg.direct + dmg.dot + dmg.summon + dmg.construct + dmg.gearProc + dmg.inheritance) - prevDmgTotal;
    const mercDelta = Math.max(0, (preWaveHp - waveRef.reduce((s, e) => s + Math.max(0, e.hp), 0)) - postHeroDmg);
    if (mercDelta > 0.01) dmg.merc += mercDelta;
    for (const ev of c.defenseEvents || []) {
      if (ev.kind === 'hit_resolved' && Array.isArray(ev.damageByElement)) {
        dmg.gearProc += ev.damageByElement.reduce((a, b) => a + b, 0);
      }
    }

    if (!w.activeAction) stats.idleFrames += 1;
    const mercAliveNow = c.merc.hp > 0;
    if (mercAliveNow) stats.mercAliveFrames += 1;
    if (prevMercAlive && !mercAliveNow) stats.mercDeaths += 1;
    prevMercAlive = mercAliveNow;

    const beltNow = c.belt.heal + c.belt.rejuv + c.belt.mana;
    if (beltNow < prevBeltSum) stats.potionsUsed += (prevBeltSum - beltNow);
    prevBeltSum = beltNow;

    const newLogs = m.HeadlessEventLog.logs.slice(prevLogLen);
    prevLogLen = m.HeadlessEventLog.logs.length;
    const defeated = fx.getHcDefeated();
    // Softcore defeat replaces the belt even when the bounded event log is full.
    const revived = trace ? beltBefore !== c.belt : newLogs.some((l) => String(l.msg).includes('营地圣光庇护'));
    if (revived) { stats.heroDeaths += 1; trace?.resets.push(frames); }
    if (defeated) { stats.heroDeaths += 1; if (trace) trace.outcome = 'defeat'; break; }
    if (c.tick === prevTick && c.enemies.length === 0) { if (trace) trace.outcome = 'stopped'; break; }
    if (waveRef !== c.enemies) {
      if (waveRef.some(e => e.hp > 0)) { unearnedAdvance = true; if (trace) trace.outcome = 'retreat'; break; }
      wavesCleared += 1;
      trace?.clears.push(frames);
      if (mode === 'solo_boss' || wavesCleared >= targetWaves) {
        bossKilled = mode === 'solo_boss';
        if (trace) trace.outcome = 'cleared';
        break;
      }
    }
  }
  if (trace) {
    trace.idleFrames = stats.idleFrames;
    trace.disabledSlots = fx.snap.heroWear.disabledSlots;
  }
  const realCleared = !unearnedAdvance && (mode === 'solo_boss' ? bossKilled : wavesCleared >= targetWaves);
  const result = summarizeSeedMetrics(mode, frames, wavesCleared, bossKilled, realCleared, dmg, stats, fx);
  return trace ? { ...result, trace } : result;
}

export function runMultiSeedScenario(m, cfg, seeds = BALANCE_SEEDS) {
  const needTrace = Boolean(cfg.traceV48 || cfg.attachDecisionTrace);
  const runs = seeds.map((seed) => runSingleCombatSeed(m, { ...cfg, traceV48: needTrace, seed }));
  const avg = (fn) => Number((runs.reduce((s, r) => s + fn(r), 0) / runs.length).toFixed(2));
  const idleReasons = {};
  let totalIdleFrames = 0;
  if (cfg.attachDecisionTrace) {
    for (const r of runs) {
      totalIdleFrames += r.trace?.idleFrames ?? 0;
      for (const f of r.trace?.idle ?? []) idleReasons[f.reason] = (idleReasons[f.reason] ?? 0) + 1;
    }
  }
  return {
    masteryId: cfg.pm.masteryId,
    branch: cfg.branch,
    tier: cfg.tier,
    mode: cfg.mode,
    seeds,
    nakedLegal: runs[0].bareInfo ? runs[0].bareInfo.nakedLegal : true,
    nakedNote: runs[0].bareInfo ? runs[0].bareInfo.reason : null,
    nakedFallbackBases: runs[0].bareInfo ? runs[0].bareInfo.fallbackBases : [],
    avgWaveFrames: cfg.mode === 'waves' ? avg((r) => r.avgWaveFrames) : null,
    avgWaveSec: cfg.mode === 'waves' ? avg((r) => r.avgWaveSec) : null,
    ttkFrames: cfg.mode === 'solo_boss' ? avg((r) => r.ttkFrames) : null,
    ttkSec: cfg.mode === 'solo_boss' ? avg((r) => r.ttkSec) : null,
    bossKillRatePct: cfg.mode === 'solo_boss' ? avg((r) => (r.bossKilled ? 100 : 0)) : null,
    effectiveDps: avg((r) => r.effectiveDps),
    damageSharePct: {
      direct: avg((r) => r.damageSharePct.direct),
      dot: avg((r) => r.damageSharePct.dot),
      summon: avg((r) => r.damageSharePct.summon),
      construct: avg((r) => r.damageSharePct.construct),
      gearProc: avg((r) => r.damageSharePct.gearProc),
    },
    damageLedgerSplitPct: {
      direct: avg((r) => r.damageLedgerSplitPct.direct),
      dot: avg((r) => r.damageLedgerSplitPct.dot),
      summon: avg((r) => r.damageLedgerSplitPct.summon),
      merc: avg((r) => r.damageLedgerSplitPct.merc),
      construct: avg((r) => r.damageLedgerSplitPct.construct),
      gearProc: avg((r) => r.damageLedgerSplitPct.gearProc),
      inheritance: avg((r) => r.damageLedgerSplitPct.inheritance),
    },
    resourceIdleRatePct: avg((r) => r.resourceIdleRatePct),
    actionIdleRatePct: avg((r) => r.actionIdleRatePct),
    realClearRatePct: avg((r) => (r.realCleared ? 100 : 0)),
    ...(cfg.attachDecisionTrace ? { idleReasonCounts: idleReasons, totalIdleFrames } : {}),
    potionsPer100Sec: avg((r) => r.potionsPer100Sec),
    heroDeathRatePer100Waves: avg((r) => r.heroDeathRatePer100Waves),
    mercDeathsPer100Waves: avg((r) => r.mercDeathsPer100Waves),
    mercSurvivalRatePct: avg((r) => r.mercSurvivalRatePct),
    disabledSlots: Math.max(...runs.map((r) => r.disabledSlots)),
    mfPct: runs[0].mfPct,
  };
}

export function measureIndependentEconomy(m, { difficulty = 'nightmare', areaLevel = 55, mfPct = 50, avgWaveSec = 6.5, sampleWaves = 300 }) {
  const pm = m.V4_STATIC_REGISTRY_BUNDLE.primaryMasteries[0];
  const buildSpec = buildCanonicalHeroBuild(m, pm, 'L', 75);
  let state = {
    ...m.createFreshPioneerSessionV41({
      accountId: 'econ', slotId: 'econ_probe', domain: 'normal', heroName: '经济统计', build: buildSpec,
    }),
    difficulty,
  };
  const rarityCounts = { normal: 0, magic: 0, rare: 0, unique: 0, set: 0, monster_infrequent: 0 };
  let itemsKept = 0;
  const initJewels = (state.wallet.jewels ?? []).length;
  const initRelics = (state.wallet.relics ?? []).length;
  const lootFilter = { salvageWhite: true, autoStashValuableBases: true, autoSortStash: false, salvageMagic: false, salvageRare: false };

  for (let i = 1; i <= sampleWaves; i++) {
    const beforeStash = (state.stash ?? []).length;
    const beforeItems = state.inventory.length + beforeStash;
    const res = m.applyStashOrCombatIntentV41(state, {
      kind: 'settle_wave_loot_v41',
      claimId: i,
      areaLevel,
      goldGain: 140 + areaLevel * 22,
      dustGain: 4,
      shardGain: 2,
      rollEquipmentDrop: true,
      rollMaterialDrop: i % 2 === 0,
      isBossEncounter: i % 10 === 0,
      lootFilter,
    }, mfPct);
    state = res.next;
    const stashNow = state.stash ?? [];
    const afterItems = state.inventory.length + stashNow.length;
    if (afterItems > beforeItems) {
      itemsKept += (afterItems - beforeItems);
      const latest = stashNow.length > beforeStash ? stashNow.at(-1) : state.inventory.at(-1);
      if (latest && latest.rarity in rarityCounts) rarityCounts[latest.rarity] += 1;
    }
    if (stashNow.length >= 490) {
      state = { ...state, stash: [] };
    }
  }

  const simulatedHours = Math.max(0.01, (sampleWaves * avgWaveSec) / 3600);
  const perHour = (n) => Number((n / simulatedHours).toFixed(2));
  const keptPerHour = itemsKept / simulatedHours;

  return {
    difficulty,
    areaLevel,
    mfPct,
    sampleWaves,
    avgWaveSec,
    simulatedHours: Number(simulatedHours.toFixed(3)),
    goldPerHour: Math.round(state.wallet.gold / simulatedHours),
    dustPerHour: Math.round((state.wallet.arcaneDust ?? 0) / simulatedHours),
    shardsPerHour: Math.round((state.wallet.forgeShards ?? 0) / simulatedHours),
    dropsPerHourByRarity: {
      normal: perHour(rarityCounts.normal),
      magic: perHour(rarityCounts.magic),
      rare: perHour(rarityCounts.rare),
      unique: perHour(rarityCounts.unique),
      set: perHour(rarityCounts.set),
      monster_infrequent: perHour(rarityCounts.monster_infrequent),
      jewel: perHour((state.wallet.jewels ?? []).length - initJewels),
      relic: perHour((state.wallet.relics ?? []).length - initRelics),
    },
    keptEquipmentPerHour: Number(keptPerHour.toFixed(2)),
    expectedHoursToFullStash500: keptPerHour > 0 ? Number((500 / keptPerHour).toFixed(2)) : null,
  };
}
