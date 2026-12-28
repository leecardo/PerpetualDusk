export function installAudioHooksInPage() {
  if (window.__v48AudioState) return window.__v48AudioState;
  const audio = { active: 0, created: 0, released: 0, base: 0 };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC?.prototype) {
    for (const fn of ['createOscillator', 'createBufferSource', 'createGain', 'createBiquadFilter', 'createDynamicsCompressor', 'createStereoPanner']) {
      const orig = AC.prototype[fn];
      if (typeof orig !== 'function') continue;
      AC.prototype[fn] = function wrappedAudioFactory(...args) {
        const node = orig.apply(this, args);
        audio.created++;
        audio.active++;
        let freed = false;
        const release = () => { if (!freed) { freed = true; audio.released++; audio.active = Math.max(audio.base, audio.active - 1); } };
        if (typeof node.addEventListener === 'function') node.addEventListener('ended', release, { once: true });
        const origDisc = node.disconnect?.bind(node);
        if (origDisc) node.disconnect = (...dArgs) => { release(); return origDisc(...dArgs); };
        if (fn !== 'createOscillator' && fn !== 'createBufferSource' && fn !== 'createDynamicsCompressor') setTimeout(release, 1200);
        return node;
      };
    }
  }
  const sfx = window.SoundFx;
  if (sfx) {
    sfx.enabled = true;
    sfx.userGestureUnlocked = true;
    sfx.init?.();
    sfx.ctx?.resume?.();
    audio.base = audio.active;
  }
  window.__v48AudioState = audio;
  return audio;
}

export function installStagePerfHooksInPage() {
  if (window.__v48PerfInstalled) return true;
  window.__v48PerfInstalled = true;
  const audio = window.__v48AudioState || { active: 0, created: 0, released: 0, base: 0 };
  const sb = window.StageBridge;
  const liveSet = () => {
    const set = new Set();
    const fb = sb.v47Feedback;
    for (const arr of [sb.pops, sb.vfxParticles, sb.burstFx, sb.shockwaves, sb.enemyProjectiles, sb.lootBeams, fb?.bleedRendSlashes, fb?.selfLifePayCues, fb?.hammerRecallCues]) {
      if (Array.isArray(arr)) for (const x of arr) set.add(x);
    }
    if (fb?.catalysisRingsByTarget) for (const v of fb.catalysisRingsByTarget.values()) set.add(v);
    return set;
  };
  let prevSet = liveSet();
  let vfxDraws = 0;
  const bucket = { active: false, t0: 0, paints: [], logicTicks: 0, created: 0, evicted: 0, peakObjVfx: 0, peakDrawVfx: 0, peakQueue: 0, peakPops: 0, peakDotBuckets: 0, peakAudio: 0, audioCreated0: 0, audioReleased0: 0, heap0: 0, heapPeak: 0, heapTotalPeak: 0, peakCompanions: 0, peakFields: 0 };
  window.__v48PerfState = { audio, bucket, resetPrev: () => { prevSet = liveSet(); } };

  const syncDiff = () => {
    const cur = liveSet();
    if (bucket.active) {
      for (const x of cur) if (!prevSet.has(x)) bucket.created++;
      for (const x of prevSet) if (!cur.has(x)) bucket.evicted++;
    }
    prevSet = cur;
    return cur.size;
  };

  const origDraw = sb.drawVfxSprite.bind(sb);
  sb.drawVfxSprite = (...args) => { vfxDraws++; return origDraw(...args); };

  const origNotify = sb.notifyTick.bind(sb);
  sb.notifyTick = (...args) => {
    const r = origNotify(...args);
    const objCount = syncDiff();
    if (bucket.active) {
      bucket.logicTicks++;
      const pops = sb.pops?.length ?? 0;
      const dots = sb.v47Feedback?.lastTelemetry?.pendingDotBuckets ?? 0;
      const recent = window.Game?.combat?.recentDmgWindow?.length ?? 0;
      bucket.peakPops = Math.max(bucket.peakPops, pops);
      bucket.peakDotBuckets = Math.max(bucket.peakDotBuckets, dots);
      bucket.peakQueue = Math.max(bucket.peakQueue, pops + dots + recent);
      bucket.peakObjVfx = Math.max(bucket.peakObjVfx, Math.max(0, objCount - pops));
    }
    return r;
  };

  const origPaint = sb.paintBattleCanvasNow.bind(sb);
  sb.paintBattleCanvasNow = (...args) => {
    vfxDraws = 0;
    const s0 = performance.now();
    const r = origPaint(...args);
    const dt = performance.now() - s0;
    const objCount = syncDiff();
    if (bucket.active) {
      bucket.paints.push(dt);
      const pops = sb.pops?.length ?? 0;
      const w = window.ChronicleRuntime?.v4Session?.getLiveWorld?.();
      const fields = (w?.persistentObjects ?? []).filter(o => o.terminationReason === null).length;
      const comps = (w?.companions ?? []).filter(u => u.state === 'ACTIVE').length;
      bucket.peakCompanions = Math.max(bucket.peakCompanions, comps);
      bucket.peakFields = Math.max(bucket.peakFields, fields);
      bucket.peakObjVfx = Math.max(bucket.peakObjVfx, Math.max(0, objCount - pops) + fields);
      bucket.peakDrawVfx = Math.max(bucket.peakDrawVfx, vfxDraws);
      bucket.peakAudio = Math.max(bucket.peakAudio, audio.active);
      const mem = performance.memory;
      if (mem) {
        bucket.heapPeak = Math.max(bucket.heapPeak, mem.usedJSHeapSize);
        bucket.heapTotalPeak = Math.max(bucket.heapTotalPeak, mem.totalJSHeapSize);
      }
    }
    return r;
  };
  return true;
}

export async function setupPerfHeroesInPage(specs) {
  window.confirm = () => true;
  const cr = window.ChronicleRuntime;
  const v41 = window.PerpetualDuskV41;
  const slotIds = {};
  for (const sp of specs) {
    const heroName = `压测_${sp.label}`;
    const inp = document.getElementById('inpV41HeroName');
    const sel = document.getElementById('selV41MasteryId');
    if (inp) inp.value = heroName;
    if (sel) { sel.value = sp.masteryId; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    document.getElementById('btnV41CreateFreshHero')?.click();
    const createDeadline = Date.now() + 15000;
    while (Date.now() < createDeadline) {
      const curSlot = cr.getActiveSlot?.();
      const curSess = v41.session?.getSession?.();
      if (cr.hasActiveCharacter?.() && curSlot && !curSlot.isStandbyPreview && curSlot.heroName === heroName && curSess?.heroMeta?.heroName === heroName) break;
      await new Promise(r => setTimeout(r, 40));
    }
    window.Game.paused = true;
    await window.waitForV41SettlementDrainV4?.();
    const sl = cr.getActiveSlot();
    if (!sl || sl.isStandbyPreview || sl.heroName !== heroName) throw new Error('Hero creation timed out for ' + heroName);
    sl.level = 75;
    sl.difficulty = 'nightmare';
    sl.clearedDifficulties = ['normal'];
    sl.unlockedDifficulties = ['normal', 'nightmare', 'hell'];
    sl.unlockedActsByDiff = { normal: [1, 2, 3, 4, 5], nightmare: [1, 2, 3, 4, 5], hell: [1, 2, 3] };
    sl.battleTrackMode = 'waypoint';
    sl.secondaryMastery = sp.secondaryMastery || '';
    sl.charBuild = { ...sl.charBuild, ...sp.charBuild };
    if (sp.priRanks) sl.charBuildV2 = { priRanks: sp.priRanks };
    await window.syncV41HeroProgressionFromHostSlotV4?.(sl);
    await window.waitForV41SettlementDrainV4?.();
    if (v41.session.getSession().build.level !== 75) throw new Error('Build sync level mismatch for ' + heroName);
    const entries = Object.entries(sp.equippedBySlot);
    for (const [, item] of entries) v41.session.injectInventoryItemForTownTest(item);
    let pendingEquip = entries;
    for (let pass = 0; pass < 2 && pendingEquip.length > 0; pass++) {
      const retry = [];
      for (const [slotKey, item] of pendingEquip) {
        const rev = v41.session.getSession().rev;
        const res = await v41.session.commitIntent({ kind: 'equip_hero_item', smartSwap: true, expectedRev: rev, itemUid: item.itemUid, targetSlot: slotKey });
        if (!res.ok) retry.push([slotKey, item, res.errorCode || res.status]);
      }
      pendingEquip = retry;
    }
    if (pendingEquip.length > 0) throw new Error(`Equip failed for ${sp.label}: ${pendingEquip.map(x => x[0] + ':' + x[2]).join(',')}`);
    await window.waitForV41SettlementDrainV4?.();
    await cr.flushToIdb?.(true);
    slotIds[sp.label] = sl.slotId;
  }
  window.SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
  document.getElementById('campfireHallModal')?.classList.add('hidden');
  const sb = window.StageBridge;
  await sb.preloadNanoBananaAssets();
  sb.applyThemeToDom('hd2d_diorama', false);
  sb.setLowFxMode(false, false);
  document.querySelector('[data-tab="battle"]')?.click();
  return {
    slotIds,
    dpr: window.devicePixelRatio || 1,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    hasMemoryApi: Boolean(performance.memory),
    audioContextState: window.SoundFx?.ctx?.state ?? 'unavailable',
  };
}

export async function switchAndMeasureRouteInPage(slotId, seedOffset, durationMs, measure) {
  const cr = window.ChronicleRuntime;
  const sb = window.StageBridge;
  window.Game.paused = true; window.Game.speedMult = 1;
  await window.waitForV41SettlementDrainV4?.();
  cr.loadSlotIntoLiveGame(slotId, true);
  window.Game.paused = true;
  await window.PerpetualDuskV41.switchOrSyncActiveHostSlot?.();
  window.Game.paused = true;
  await window.waitForV41SettlementDrainV4?.();
  if ((window.PerpetualDuskV41.session?.getSession?.()?.inventory?.length ?? 0) >= 24) {
    await window.depositAllUnlockedToV41StashFromHostV4?.();
    await window.waitForV41SettlementDrainV4?.();
  }
  window.SanctuaryBuildAndCodex?.closeCampfireHall?.(true);
  document.getElementById('campfireHallModal')?.classList.add('hidden');
  document.querySelector('[data-tab="battle"]')?.click();
  const okWp = cr.setBattleTrackMode('waypoint');
  if (!okWp) {
    const sl = cr.getActiveSlot();
    const d1 = sl.dagNodes?.find(n => n.depth === 1);
    if (d1) cr.advanceToDagNode(d1.nodeId, false);
  }
  const sl = cr.getActiveSlot();
  cr.v4Session.syncFromShellSlot(sl);
  cr.v4Session.syncLoadoutToLiveWorld();
  if (window.Game.combat) window.Game.combat.enemies = [];
  sb.resetStageFeedbackOnBoundaryV47('wave_change');
  window.Game.speedMult = 5;
  window.Game.paused = false;
  window.stepSingleTick();
  if (!window.Game.combat?.enemies?.length) throw new Error('No active enemies spawned for ' + slotId);
  const w = cr.v4Session.getLiveWorld();
  w.rng = {
    combatHitAndCrit: (0x20261219 + seedOffset) >>> 0,
    triggerAndProc: (0x20261220 + seedOffset) >>> 0,
    lootAndForge: (0x20261221 + seedOffset) >>> 0,
    encounterSpawn: (0x48010001 + seedOffset) >>> 0,
  };
  const st = window.__v48PerfState;
  st.resetPrev();
  const mem0 = performance.memory?.usedJSHeapSize ?? null;
  if (measure) {
    Object.assign(st.bucket, {
      active: true, t0: performance.now(), paints: [], logicTicks: 0, created: 0, evicted: 0,
      peakObjVfx: 0, peakDrawVfx: 0, peakQueue: 0, peakPops: 0, peakDotBuckets: 0,
      peakAudio: st.audio.active, audioCreated0: st.audio.created, audioReleased0: st.audio.released,
      heap0: mem0 ?? 0, heapPeak: mem0 ?? 0, heapTotalPeak: performance.memory?.totalJSHeapSize ?? 0,
      peakCompanions: 0, peakFields: 0,
    });
  }
  await new Promise(r => setTimeout(r, durationMs));
  window.Game.paused = true;
  const elapsedSec = (performance.now() - (measure ? st.bucket.t0 : performance.now() - durationMs)) / 1000;
  if (!measure) return { elapsedSec };
  st.bucket.active = false;
  const sorted = [...st.bucket.paints].sort((a, b) => a - b);
  const pct = q => sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * q) - 1))] : 0;
  const sum = sorted.reduce((a, b) => a + b, 0);
  const memEnd = performance.memory?.usedJSHeapSize ?? null;
  return {
    elapsedSec: Number(elapsedSec.toFixed(3)), paintFrames: sorted.length, logicTicks: st.bucket.logicTicks,
    paintP50Ms: Number(pct(0.50).toFixed(3)), paintP95Ms: Number(pct(0.95).toFixed(3)), paintP99Ms: Number(pct(0.99).toFixed(3)),
    paintMeanMs: Number((sorted.length ? sum / sorted.length : 0).toFixed(3)), paintMaxMs: Number((sorted.at(-1) ?? 0).toFixed(3)),
    longFramesOver16_7Ms: sorted.filter(v => v > 16.67).length, longFramesOver33_3Ms: sorted.filter(v => v > 33.33).length, longFramesOver50Ms: sorted.filter(v => v > 50).length,
    peakConcurrentVfx: Math.max(st.bucket.peakObjVfx, st.bucket.peakDrawVfx), peakConcurrentVfxObjects: st.bucket.peakObjVfx, peakVfxDrawsPerFrame: st.bucket.peakDrawVfx,
    createdTotal: st.bucket.created, evictedTotal: st.bucket.evicted,
    createdPerSec: Number((st.bucket.created / elapsedSec).toFixed(2)), evictedPerSec: Number((st.bucket.evicted / elapsedSec).toFixed(2)),
    peakQueueDepth: st.bucket.peakQueue, peakPops: st.bucket.peakPops, peakPendingDotBuckets: st.bucket.peakDotBuckets,
    heapUsedStartBytes: mem0, heapUsedEndBytes: memEnd,
    heapUsedPeakBytes: mem0 !== null ? st.bucket.heapPeak : null, heapTotalPeakBytes: mem0 !== null ? st.bucket.heapTotalPeak : null,
    audioActiveBase: st.audio.base, audioActivePeak: st.bucket.peakAudio, audioActiveEnd: st.audio.active,
    audioCreated: st.audio.created - st.bucket.audioCreated0, audioReleased: st.audio.released - st.bucket.audioReleased0,
    peakCompanions: st.bucket.peakCompanions, peakPersistentFields: st.bucket.peakFields, rawPaints: sorted,
  };
}
