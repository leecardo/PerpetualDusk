/**
 * Web Worker Anti-Throttle 25fps Clock (with Spiral-of-Death Circuit Breaker),
 * Parallel Multi-Slot Offline Monte Carlo Solver & Nephalem Phantom Build-Code Engine.
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  BASES, RUNES, UNIQUES, SET_ITEMS, MASTERY_DEFS, DIFFICULTY_TIERS,
  WAYPOINT_HUNT_ZONES, HORADRIC_JEWELS, rollWeightedRuneFromPool, rollProceduralRareJewel, rollVariableHoradricJewel, getDualClassTitle,
  getUniqueGrailRarityTier, getSetGrailRarityTier, rollWeightedUniqueFromPool, rollWeightedSetFromPool
} from '../data';
import { Game } from '../state';
import {
  SoundFx, StageBridge, showToast, pushLog, renderAll, renderBattleDynamic, renderHud,
  switchMainTab, nowMonotonicMs, encodeBase64Utf8, decodeBase64Utf8, getUiHooks
} from '../ports';
import {
  randInt, uid, calcSorcCastFrames, calcEffectiveUniqueMf,
  calcEffectiveSetMf, calcDeliriumMetrics, scoreItemForLockbox
} from '../formulas/animBreakpoints';
import {
  getHeroAggregatedStats, getMercAggregatedStats, getActiveMercSpec,
  getEffectiveHeroSkillBonus, calcMasteryActionFrames, ensureSlotDifficultyFields,
  ensureSlotWaypointFields, calcHeroLevelDamageScale, getActiveMasteryKit,
  getGrailBonuses, getMobilityProfile, rechargeTeleportItemsAtCamp
} from '../formulas/statsAndPierce';
import { createItemFromUnique, createItemFromSet, createRareItem } from '../items/itemFactory';
import { Stage6Runtime } from '../items/craftingAndCube';
import { spawnWaveForCurrentNode, Stage7Runtime } from './monsterEcology';
import { stepSingleTick } from './combatTickEngine';
import { ChronicleRuntime } from './chronicleKernel';

export function simulateOfflineTwoHours() {
  const openModal = getUiHooks().openStage8DispatchModal;
  if (typeof openModal === 'function' && openModal(2)) {
    return null;
  }
  const heroStats = getHeroAggregatedStats();
  const castF = calcSorcCastFrames(heroStats.faster_cast_rate, true);
  const skillLv = 20 + getEffectiveHeroSkillBonus(heroStats);
  const estDps = Math.round(((1900 * (1 + skillLv * 0.22)) / (castF / 25)) * (Game.sunderEnabled ? 1.35 : 0.72));
  const avgClearSec = Number(Math.max(2.4, 38000 / Math.max(800, estDps)).toFixed(2));
  const clearWaves = Math.floor((2 * 3600) / avgClearSec);

  let runesFound = 0;
  let uniquesFound = 0;
  let dustGained = 0;
  let shardsGained = 0;
  let wsGained = 0;

  for (let i = 0; i < Math.min(280, Math.floor(clearWaves / 4)); i++) {
    if (Math.random() < 0.24) {
      const r = RUNES[randInt(0, RUNES.length - 1)];
      Game.drawer.runes[r.id] = (Game.drawer.runes[r.id] || 0) + 1;
      Game.grail.runes.add(r.id);
      runesFound++;
    }
    if (Math.random() < 0.016 && Game.stash.length < 160) {
      const heroLvNow = ChronicleRuntime.initialized ? (ChronicleRuntime.getActiveSlot()?.level || 1) : (heroStats.heroLevel || 1);
      const eligU = UNIQUES.filter(x => !x.isMonsterInfrequent && !x.isWt3PinnacleRelic && (x.qlvl || 30) <= Math.max(12, heroLvNow + 4));
      const uPool = eligU.length > 0 ? eligU : UNIQUES.filter(x => !x.isMonsterInfrequent && !x.isWt3PinnacleRelic && (x.qlvl || 30) <= 36);
      const u = uPool[randInt(0, uPool.length - 1)];
      const it = createItemFromUnique(u.id, false, heroLvNow >= 48 && Math.random() < 0.35 ? randInt(1, 3) : 0);
      Game.stash.unshift(it);
      Game.grail.uniques.add(u.id);
      uniquesFound++;
    }
    if (Math.random() < 0.022) {
      Game.drawer.materials.worldstone_shard += 1;
      wsGained++;
    }
    dustGained += 2;
    if (i % 3 === 0) shardsGained += 1;
  }
  Game.drawer.materials.arcane_dust += dustGained;
  Game.drawer.materials.blacksmith_shard += shardsGained;
  if (ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  SoundFx.uniqueDrop();
  const report = { castF, avgClearSec, clearWaves, uniquesFound, runesFound, wsGained, dustGained, shardsGained };
  getUiHooks().showOfflineReportModal(report);
  renderAll();
  return report;
}

export function exportCurrentBuildCode(): string {
  const st = getHeroAggregatedStats();
  const sl = ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
  const pri = sl ? sl.primaryMastery : 'storm_sorcery';
  const sec = sl ? sl.secondaryMastery : 'horadric_arcanist';
  const mName = MASTERY_DEFS[pri] ? MASTERY_DEFS[pri].name : pri;
  const mercSpec = getActiveMercSpec();
  const payload = {
    v: 2,
    name: sl ? `${sl.heroName}·${mName}` : mName,
    lvl: sl ? (sl.level || 85) : 88,
    pri,
    sec,
    merc: mercSpec.shortTab,
    fcr: st.faster_cast_rate || 0,
    ias: st.increased_attack_speed || 0,
    sk: getEffectiveHeroSkillBonus(st, sl),
    pierce: st.enemy_light_res_pierce || 0,
    dr: st.damage_reduced_pct || 0,
    hp: st.maxHp || 1500,
    wep: Game.equipped.weapon ? Game.equipped.weapon.displayName : '徒手战技',
  };
  const code = 'PD-BUILD-' + encodeBase64Utf8(JSON.stringify(payload));
  getUiHooks().onBuildCodeGenerated(code);
  showToast(`已生成【Lv.${payload.lvl} ${payload.name} + ${payload.merc}】构建码并复制到剪贴板！`, 'gold');
  return code;
}

export function summonPhantomFromCode(rawCode: string) {
  let parsed: any = { name: '天梯第一游侠·卡夏之影', lvl: 94, pri: 'valkyrie_ranger', merc: 'A5重卫', hp: 2100, sk: 16, ias: 45, fcr: 35, dr: 25 };
  if (rawCode && (rawCode.trim().startsWith('PD-BUILD-') || rawCode.trim().startsWith('D2R-IDLE-'))) {
    try {
      const b64 = rawCode.trim().replace(/^(PD-BUILD-|D2R-IDLE-)/, '');
      const obj = JSON.parse(decodeBase64Utf8(b64));
      if (obj && obj.name) parsed = obj;
    } catch {
      showToast('构建码格式无效，已为你召唤默认满配奈非天幻影！', 'warn');
    }
  }
  const pLvl = Math.max(12, Math.min(99, Number(parsed.lvl) || 92));
  const scaleHp = pLvl < 40 ? Math.max(2400, (parsed.hp || 450) * 7) : Math.max(26000, (parsed.hp || 1800) * 18);
  const baseAtk: [number, number] = pLvl < 40
    ? [38, 72]
    : [225 + Math.min(120, (parsed.sk || 10) * 4), 385 + Math.min(180, (parsed.sk || 10) * 6)];
  const speedF = Math.max(9, 16 - Math.floor(((parsed.ias || 0) + (parsed.fcr || 0)) / 35));
  const phantom = {
    uid: uid('phm'),
    name: `堕落奈非天幻影 · ${parsed.name}${parsed.merc ? ` [携${parsed.merc}]` : ''} (Lv.${pLvl})`,
    isBoss: true,
    isElite: true,
    lvl: pLvl,
    hp: scaleHp,
    maxHp: scaleHp,
    rawLightRes: pLvl < 40 ? 45 : 112,
    physRes: Math.min(60, 25 + Math.floor((parsed.dr || 20) * 0.5)),
    atkDmg: baseAtk,
    elapsed: 0,
    totalF: speedF,
    lowerResistTicks: 0,
  };
  switchMainTab('battle');
  spawnWaveForCurrentNode(phantom);
  showToast(`【${phantom.name}】已降临战场！击败必掉永恒余烬与世界之石碎片！`, 'gold');
  renderAll();
  return phantom;
}

export const Stage8Runtime: any = {
  FARM_ROUTES: {
    tz_sanctuary:      { id: 'tz_sanctuary', name: '混沌避难所 · 恐怖地带 (TC87暗金/LP/世界石)', recPower: 100, waveHp: 108000, runeMult: 1.15, uniqMult: 1.65, lpBonus: 0.20, wsMult: 1.65, keyPool: 'mixed', keyRate: 0.030 },
    countess_tower:    { id: 'countess_tower', name: '遗忘高塔五层 · 女伯爵 (符文×2.35/恐惧钥)', recPower: 72, waveHp: 78000, runeMult: 2.35, uniqMult: 0.80, lpBonus: 0.08, wsMult: 1.0, keyPool: 'terror', keyRate: 0.075 },
    nihlathak_halls:   { id: 'nihlathak_halls', name: '痛苦之厅 · 尼拉塞克 (高危尸爆/毁灭钥专产)', recPower: 128, waveHp: 124000, runeMult: 1.20, uniqMult: 1.25, lpBonus: 0.15, wsMult: 1.40, keyPool: 'destruction', keyRate: 0.085 },
    travincal_council: { id: 'travincal_council', name: '崔凡克议会 · 苦修圣地 (挖尸双抽×1.55/高号符文)', recPower: 95, waveHp: 96000, runeMult: 1.75, uniqMult: 1.20, lpBonus: 0.12, wsMult: 1.2, keyPool: 'hate', keyRate: 0.050 }
  },

  worker: null,
  workerUrl: null,
  fallbackTimerId: null,
  driverKind: 'web_worker',
  lastPulseMs: null,
  accumulatorMs: 0,
  spiralCutoffMs: 3000,
  recentJitters: [],
  tickHistory: [],
  catchUpCount: 0,
  lastReportHtml: '',

  buildWorkerSource() {
    return [
      'let timerId = null;',
      'let seq = 0;',
      'function start(ms) {',
      '  if (timerId !== null) clearInterval(timerId);',
      '  timerId = setInterval(() => { seq += 1; self.postMessage({ type: "PULSE", seq, t: Date.now() }); }, Math.max(8, ms | 0));',
      '}',
      'self.onmessage = (e) => {',
      '  const m = e.data || {};',
      '  if (m.type === "START" || m.type === "SET_INTERVAL") start(m.intervalMs || 40);',
      '  else if (m.type === "STOP" && timerId !== null) { clearInterval(timerId); timerId = null; }',
      '};'
    ].join('\n');
  },

  restartAntiThrottleClock() {
    if (Game.timerId) { clearInterval(Game.timerId); Game.timerId = null; }
    if (this.fallbackTimerId) { clearInterval(this.fallbackTimerId); this.fallbackTimerId = null; }

    const targetIntervalMs = Math.max(8, Math.round(40 / Game.speedMult));
    this.lastPulseMs = nowMonotonicMs();
    this.accumulatorMs = 0;

    if (!this.worker && typeof Worker !== 'undefined' && typeof Blob !== 'undefined') {
      try {
        const blob = new Blob([this.buildWorkerSource()], { type: 'application/javascript' });
        this.workerUrl = URL.createObjectURL(blob);
        this.worker = new Worker(this.workerUrl);
        this.worker.onmessage = () => this.onClockHeartbeat(nowMonotonicMs());
        this.worker.onerror = () => this.switchToFallbackTimer();
        this.driverKind = 'web_worker';
      } catch (_) {
        this.worker = null;
        this.driverKind = 'fallback_monotonic';
      }
    }

    if (this.worker) {
      this.worker.postMessage({ type: 'SET_INTERVAL', intervalMs: targetIntervalMs });
    } else {
      this.switchToFallbackTimer();
    }
    this.updateClockBadge();
  },

  switchToFallbackTimer() {
    if (this.worker) {
      try { this.worker.terminate(); } catch (_) {}
      this.worker = null;
    }
    this.driverKind = 'fallback_monotonic';
    if (this.fallbackTimerId) clearInterval(this.fallbackTimerId);
    const targetIntervalMs = Math.max(8, Math.round(40 / Game.speedMult));
    this.fallbackTimerId = setInterval(() => this.onClockHeartbeat(nowMonotonicMs()), targetIntervalMs);
  },

  _lastVsyncDrivenMs: 0,
  _lastDomHudSyncMs: 0,
  _lastAliveEnemySig: '',

  syncBattleDomThrottled(nowMs, force = false) {
    const aliveCnt = (Game.combat && Array.isArray(Game.combat.enemies))
      ? Game.combat.enemies.filter(e => e.hp > 0).length
      : 0;
    const curSig = `${Game.currentNodeIndex}:${aliveCnt}:${Game.combat?.hero?.fhrLeft > 0 ? 1 : 0}`;
    const sigChanged = curSig !== this._lastAliveEnemySig;
    if (force || sigChanged || (nowMs - (this._lastDomHudSyncMs || 0) >= 96)) {
      this._lastAliveEnemySig = curSig;
      this._lastDomHudSyncMs = nowMs;
      renderHud();
      renderBattleDynamic();
    }
  },

  _advanceFixedAccumulator(nowMs) {
    if (this.lastPulseMs === null) {
      this.lastPulseMs = nowMs;
      return 0;
    }
    const deltaMs = Math.max(0, nowMs - this.lastPulseMs);
    this.lastPulseMs = nowMs;

    if (Game.paused) {
      this.accumulatorMs = 0;
      return 0;
    }
    if (typeof StageBridge !== 'undefined' && (StageBridge.hitStopFrames || 0) > 0) {
      StageBridge.hitStopFrames = Math.max(0, StageBridge.hitStopFrames - 1);
      this.accumulatorMs = 0;
      return 0;
    }

    const stepMs = 40 / Game.speedMult;
    if (deltaMs <= this.spiralCutoffMs) {
      this.recentJitters.push(Math.abs(deltaMs - stepMs));
      if (this.recentJitters.length > 30) this.recentJitters.shift();
    }

    // 螺旋死亡熔断保护（Spiral-of-Death Guard）：后台挂起 > 3秒切回时自动转入蒙特卡洛快进推演
    if (deltaMs > this.spiralCutoffMs) {
      this.catchUpCount += 1;
      this.accumulatorMs = 0;
      const awaySec = Math.round(deltaMs / 1000);
      if (awaySec >= 5 && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        this.executeParallelMonteCarlo(awaySec, true);
      }
      this.updateClockBadge();
      this.syncBattleDomThrottled(nowMs, true);
      return 0;
    }

    this.accumulatorMs += deltaMs;
    let ticksToRun = Math.floor(this.accumulatorMs / stepMs);
    if (ticksToRun > 15) ticksToRun = 15;
    this.accumulatorMs -= ticksToRun * stepMs;

    if (ticksToRun > 0) {
      for (let i = 0; i < ticksToRun; i++) stepSingleTick();
      this.tickHistory.push({ t: nowMs, n: ticksToRun });
      const cutoff = nowMs - 1500;
      while (this.tickHistory.length > 0 && this.tickHistory[0].t < cutoff) this.tickHistory.shift();
      this.syncBattleDomThrottled(nowMs, false);
      if (Game.combat.tick % 12 === 0) this.updateClockBadge();
    }
    return Math.max(0, Math.min(0.995, this.accumulatorMs / stepMs));
  },

  stepFromVsync(nowMs) {
    this._lastVsyncDrivenMs = nowMs;
    return this._advanceFixedAccumulator(nowMs);
  },

  onClockHeartbeat(nowMs) {
    // 当页面处于前台且 VSync 画布渲染循环正在实时驱动固定步长时，跳过 Worker 异步抢拍以彻底根除双时钟拍频顿挫；
    // 一旦切至后台标签页、最小化或切换到非画布页签 (>90ms 无 rAF)，Worker 立即零缝隙接管后台 25fps 帧推进！
    const pageHidden = getUiHooks().isPageHidden();
    if (!pageHidden && (nowMs - (this._lastVsyncDrivenMs || 0) < 90)) {
      return;
    }
    this._advanceFixedAccumulator(nowMs);
  },

  getClockTelemetry() {
    const now = nowMonotonicMs();
    const sumT = this.tickHistory.reduce((s, x) => s + x.n, 0);
    const span = this.tickHistory.length >= 2 ? Math.max(250, now - this.tickHistory[0].t) : 1000;
    const tps = this.tickHistory.length >= 2 ? ((sumT * 1000) / span).toFixed(1) : (25 * Game.speedMult).toFixed(1);
    const jitter = this.recentJitters.length > 0
      ? (this.recentJitters.reduce((a, b) => a + b, 0) / this.recentJitters.length).toFixed(1)
      : '0.2';
    return { tps, jitter, driverLabel: this.driverKind === 'web_worker' ? 'Worker线程' : '单调时钟', catchUpCount: this.catchUpCount };
  },

  updateClockBadge() {
    const tm = this.getClockTelemetry();
    getUiHooks().updateClockBadgeUI(`${tm.driverLabel} ${tm.tps}fps · ±${tm.jitter}ms${tm.catchUpCount > 0 ? ` · 追帧×${tm.catchUpCount}` : ''}`);
  },

  ensureSlotDefaultRoute(slot) {
    if (!slot.assignedRouteId || !this.FARM_ROUTES[slot.assignedRouteId]) {
      if (slot.primaryMastery === 'zealot_penitent') slot.assignedRouteId = 'travincal_council';
      else if (slot.primaryMastery === 'necrotic_artifice') slot.assignedRouteId = 'countess_tower';
      else if (slot.primaryMastery === 'holy_crusader') slot.assignedRouteId = 'nihlathak_halls';
      else slot.assignedRouteId = 'tz_sanctuary';
    }
    return slot.assignedRouteId;
  },

  evaluateSlotForRoute(slot, forceHighRiskHcTest = false) {
    const routeId = forceHighRiskHcTest && slot.realm === 'hardcore'
      ? 'nihlathak_halls'
      : this.ensureSlotDefaultRoute(slot);
    const route = this.FARM_ROUTES[routeId];
    const isCurrent = (typeof ChronicleRuntime !== 'undefined') && slot.slotId === ChronicleRuntime.activeSlotId;

    let castF = 9;
    let skTotal = 12;
    let ehp = 1650;
    let uncappedRes = 125;
    let drPct = 20;
    let mfPct = 180;
    let pierce = 35;

    let martialPowerMult = 1.0;
    let extraSurvBonus = 0;
    if (isCurrent) {
      const st = getHeroAggregatedStats();
      castF = calcMasteryActionFrames('chain_light', st);
      skTotal = getEffectiveHeroSkillBonus(st);
      ehp = st.maxHp;
      const rL = st.uncapped_lightning_resist ?? st.lightning_resist ?? 65;
      const rF = st.uncapped_fire_resist ?? st.fire_resist ?? 65;
      const rC = st.uncapped_cold_resist ?? st.cold_resist ?? 65;
      const rP = st.uncapped_poison_resist ?? st.poison_resist ?? 65;
      const minTri = Math.min(rL, rF, rC);
      uncappedRes = Math.round(minTri * 0.65 + ((rL + rF + rC + rP) / 4) * 0.35);
      drPct = st.damage_reduced_pct || 0;
      mfPct = st.magic_find || 120;
      pierce = (st.enemy_light_res_pierce || 0) + Math.round((st.pierce_arrow_pct || 0) * 0.45) || 35;
      const curKit = getActiveMasteryKit();
      const eqW = Game.equipped.weapon;
      const avgWep = (eqW && eqW.identified && !eqW.ethBroken && Array.isArray(eqW.weaponDamage))
        ? (eqW.weaponDamage[0] + eqW.weaponDamage[1]) / 2
        : 0;
      const griefFlat = (curKit.isMartial || slot.primaryMastery === 'holy_crusader') ? (st.flat_grief_damage || 0) : 0;
      const wepBoost = (curKit.isMartial || slot.primaryMastery === 'primal_druid')
        ? (1 + (avgWep + griefFlat) / 260) * (1 + (st.enhanced_damage_pct || 0) / 420)
        : (1 + griefFlat / 400);
      const critCbBoost = (1 + (st.crit_deadly_pct || 0) * 0.0065) * (1 + (st.crushing_blow_pct || 0) * 0.0038) * (1 + (st.keystone_synergy_pct || 0) * 0.005);
      martialPowerMult = Math.min(4.5, wepBoost * critCbBoost);
      extraSurvBonus = ((st.est_evade_pct || 18) * 0.0025) + ((st.cannot_be_frozen || 0) > 0 ? 0.06 : 0);
    } else {
      // 后台非激活槽根据角色真实等级、8专精特性与4章异构随从契约推算战力基准
      const sLvl = slot.level || 85;
      castF = (slot.primaryMastery === 'horadric_arcanist' || slot.primaryMastery === 'valkyrie_ranger') ? 8 : 9;
      skTotal = sLvl < 70 ? Math.max(1, Math.floor(sLvl / 6)) : Math.max(8, sLvl - 76);
      const mercHpMult = slot.mercType === 'act5_barbarian' ? 1.25 : (slot.primaryMastery === 'primal_druid' ? 1.35 : 1.0);
      ehp = Math.round((sLvl < 70 ? (260 + sLvl * 22) : (1480 + (sLvl - 85) * 75 + (slot.ironGolem ? 280 : 0))) * mercHpMult);
      uncappedRes = sLvl < 70 ? (75 + Math.floor(sLvl * 0.6)) : (slot.sunderEnabled ? 82 : 132);
      drPct = (slot.realm === 'hardcore' ? 22 : 16) + (slot.mercType === 'act3_ironwolf' ? 10 : 0);
      mfPct = sLvl < 70 ? (35 + sLvl * 2) : 165;
      pierce = slot.primaryMastery === 'valkyrie_ranger' ? 45 : 35;
    }

    if (forceHighRiskHcTest && slot.realm === 'hardcore') {
      // 12h 高压测试模拟越级低抗强闯尼拉塞克尸爆神殿，检验 HC 零冤死紧急回城熔断！
      uncappedRes = 18;
      ehp = 1080;
      drPct = 5;
    }

    const sLvl = slot.level || 85;
    const pioneerWaveScale = sLvl < 70 ? Math.max(0.08, Math.pow(sLvl / 75, 1.65)) : 1.0;
    const effWaveHp = Math.max(950, Math.round(route.waveHp * pioneerWaveScale));
    const effRecPower = sLvl < 70 ? Math.max(22, Math.round(route.recPower * (0.25 + (sLvl / 70) * 0.65))) : route.recPower;

    const castsPerSec = 25 / Math.max(7, castF);
    const effSk = (sLvl < 70 ? Math.max(2, Math.floor(sLvl * 0.22)) : 12) + skTotal;
    const skillMult = 1 + Math.min(16, effSk) * 0.085 + Math.max(0, effSk - 16) * 0.04;
    const mercDpsBonus = slot.mercType === 'act1_rogue' ? 1.18 : (slot.mercType === 'act3_ironwolf' ? 1.16 : 1.10);
    const pierceMult = (slot.sunderEnabled ? 1.20 : 0.95) * (1 + pierce * 0.005) * mercDpsBonus;
    const isPureCasterSlot = !['zealot_penitent', 'valkyrie_ranger'].includes(slot.primaryMastery)
      && !(slot.primaryMastery === 'shadow_assassin' && slot?.charBuild?.doctrine === 'B')
      && !(slot.primaryMastery === 'holy_crusader' && slot?.charBuild?.doctrine === 'B')
      && !(slot.primaryMastery === 'primal_druid' && slot?.charBuild?.doctrine === 'B');
    const casterParityMult = isPureCasterSlot ? (1.18 * (1 + Math.min(0.65, Math.max(0, skTotal - 2) * 0.026))) : 1.0;
    const baseDpsCoef = Math.round(1350 * calcHeroLevelDamageScale(sLvl));
    const estDps = Math.round(baseDpsCoef * skillMult * castsPerSec * pierceMult * Math.min(2.6, martialPowerMult * casterParityMult));
    const rawTtk = Math.max(6.2, effWaveHp / Math.max(140, estDps));

    const ehpRef = sLvl < 70 ? Math.max(240, 220 + sLvl * 20) : 1550;
    const ehpScore = (ehp / ehpRef) * (1 + drPct * 0.011);
    const resBonus = Math.max(-0.35, Math.min(0.35, (uncappedRes - 55) * 0.004));
    const masterySurv = slot.primaryMastery === 'holy_crusader' ? 0.26
      : (slot.primaryMastery === 'primal_druid' ? 0.28
      : (slot.primaryMastery === 'valkyrie_ranger' ? 0.22
      : (slot.primaryMastery === 'shadow_assassin' ? 0.21
      : ((slot.ironGolem || slot.primaryMastery === 'necrotic_artifice') ? 0.16 : 0.08))));
    const mercSurv = slot.mercType === 'act5_barbarian' ? 0.16 : (slot.mercType === 'act3_ironwolf' ? 0.12 : 0.06);
    const survivalScore = Number(Math.max(0.22, Math.min(1.45, ((ehpScore + resBonus + masterySurv + mercSurv + extraSurvBonus) * 100) / effRecPower)).toFixed(2));

    const horkMult = slot.primaryMastery === 'zealot_penitent'
      ? (routeId === 'travincal_council' ? 1.55 : 1.38)
      : 1.0;

    // P1-4 将 v21 三系机动飞图效率真实折算入离线清波周期（谜团/传送压缩过波帧提速 24%，高跑/暗影突袭提速 14%）
    let mobSpeedDiv = 1.0;
    if (isCurrent) {
      const mp = getMobilityProfile(getHeroAggregatedStats());
      mobSpeedDiv = mp.hasTeleport ? (1 + Math.max(0.14, (16 - mp.transitFrames) * 0.03)) : (mp.frw >= 15 || mp.hasShadowAmbush ? 1.14 : 1.0);
    } else {
      mobSpeedDiv = (slot.primaryMastery === 'storm_sorcery' || slot.primaryMastery === 'horadric_arcanist') ? 1.22 : (slot.primaryMastery === 'shadow_assassin' || slot.primaryMastery === 'valkyrie_ranger' ? 1.14 : 1.08);
    }
    const underGeared = survivalScore < 0.78;
    const scPenalty = (slot.realm === 'softcore' && underGeared) ? (1 + (0.82 - survivalScore) * 0.9) : 1.0;
    const effTtk = Number(((rawTtk / mobSpeedDiv) * scPenalty).toFixed(2));

    return { route, routeId, castF, estDps, survivalScore, horkMult, effTtk, mfPct, underGeared };
  },

  executeParallelMonteCarlo(durationSec, isAutoBackgroundCatchup = false, forceHcStressTest = false) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    ChronicleRuntime.captureLiveGameIntoActiveSlot();

    const maxHrs = getGrailBonuses().maxOfflineHrs || 12;
    const cappedSec = Math.min(durationSec, maxHrs * 3600);

    const realmGains: Record<string, any> = {};
    const ensureRealmGainBucket = (rKey, realm, seasonId) => {
      if (!realmGains[rKey]) {
        const isPure = (seasonId || 'standard').startsWith('pioneer');
        const label = isPure
          ? `🔥 纯净开荒${realm === 'hardcore' ? '专家箱 (HC赛季域)' : '公共箱 (SC赛季域)'}`
          : (realm === 'hardcore' ? '专家级独立大箱子 (HC隔离域)' : '软核公共大箱子 (SC共享域)');
        realmGains[rKey] = { label, runes: 0, highRunes: 0, uniques: 0, lpUniques: 0, sets: 0, jewels: 0, dust: 0, shards: 0, ws: 0, keys: { terror: 0, hate: 0, destruction: 0 } };
      }
      return realmGains[rKey];
    };
    const slotCards = [];

    for (const sl of ChronicleRuntime.slots) {
      const sId = sl.seasonId || 'standard';
      const rKey = `${sl.realm}:${sId}`;
      if (!ChronicleRuntime.realms[rKey]) {
        ChronicleRuntime.realms[rKey] = sId.startsWith('pioneer')
          ? ChronicleRuntime.buildPureZeroLegacyRealm(sl.realm, sId)
          : ChronicleRuntime.buildFreshRealm(sl.realm);
      }
      const targetRealm = ChronicleRuntime.realms[rKey];
      if (!targetRealm.pandemonium) {
        const isPure = sId.startsWith('pioneer');
        targetRealm.pandemonium = {
          keys: isPure ? { terror: 0, hate: 0, destruction: 0 } : { terror: 1, hate: 1, destruction: 1 },
          organs: { horn: 0, eye: 0, brain: 0 }, openedMiniPortals: [], worldEventPct: 0, ubersSlain: 0, dcloneSlain: 0
        };
      }
      if (!Array.isArray(targetRealm.grailSets)) targetRealm.grailSets = [];
      const rg = ensureRealmGainBucket(rKey, sl.realm, sId);
      const ev = this.evaluateSlotForRoute(sl, forceHcStressTest);

      if (sl.isFallenHardcore) {
        slotCards.push({ sl, ev, skipped: true, waves: 0, runes: 0, highRunes: 0, uniques: 0, dust: 0, keysSum: 0 });
        continue;
      }

      let activeSec = cappedSec;
      let hcBailoutMsg = '';
      if (sl.realm === 'hardcore' && ev.underGeared) {
        const safeFrac = Math.max(0.22, Math.min(0.68, ev.survivalScore * 0.85));
        activeSec = Math.max(60, Math.round(cappedSec * safeFrac));
        if (activeSec < cappedSec) {
          const curDag = Array.isArray(sl.dagNodes) ? (sl.dagNodes.find(n => n.nodeId === sl.currentNodeId) || null) : null;
          const safeNodeId = ChronicleRuntime.resolveSameActSafeRetreatNodeId(sl, curDag, true);
          const safeNodeObj = Array.isArray(sl.dagNodes) ? sl.dagNodes.find(n => n.nodeId === safeNodeId) : null;
          const safeName = safeNodeObj ? safeNodeObj.name : '同幕安全营地';
          hcBailoutMsg = `第 ${Math.max(1, Math.round(activeSec / 60))} 分钟遭遇【信念+尸爆】高危精英尖刺（生存分 ${ev.survivalScore} < 0.78），Gambit 自动捏碎回城卷轴退回【${safeName}】安全待命（0阵亡 · 已获战利品全额入库）！`;
          sl.currentNodeId = safeNodeId;
          rechargeTeleportItemsAtCamp();
        }
      }

      const slotPp = Math.max(1, sl.playersCount || 1);
      const ppClearSlowdown = 1 + (slotPp - 1) * 0.22;
      const ppDropBoost = 1 + (slotPp - 1) * 0.34;
      const waves = Math.max(1, Math.floor((activeSec / (ev.effTtk * ppClearSlowdown)) * ppDropBoost));
      const buckets = Math.min(300, waves);
      const scale = waves / buckets;
      const effMfMult = 1 + Math.floor((ev.mfPct * 250) / (ev.mfPct + 250)) / 100;
      const sLvl = sl.level || 85;
      // 按角色等级与开荒阶段严格限制离线掉落阶梯（杜绝 Lv.1 纯净开荒号离线直接掉高号符文与 TC87 暗金）
      const maxRuneOrder = sLvl < 36 ? 12 : (sLvl < 71 ? 21 : 33);
      const runePool = RUNES.filter(r => r.order <= maxRuneOrder);
      const maxUniqQlvl = sLvl < 36 ? Math.max(26, sLvl + 14) : (sLvl < 71 ? Math.max(58, sLvl + 12) : 99);
      const uniqPool = UNIQUES.filter(u => !u.isMonsterInfrequent && !u.isWt3PinnacleRelic && (u.qlvl || 50) <= maxUniqQlvl);

      let sRunes = 0, sHigh = 0, sUniq = 0, sLp = 0, sWs = 0, sKeys = 0;
      const sDust = Math.max(1, Math.round(waves * 0.48 * ev.horkMult));
      const sShards = Math.max(1, Math.round(waves * 0.16 * ev.horkMult));

      for (let b = 0; b < buckets; b++) {
        const pRune = Math.min(0.45, 1 - Math.pow(1 - 0.0042 * ev.route.runeMult * ev.horkMult, scale));
        if (runePool.length > 0 && Math.random() < pRune) {
          const rPick = rollWeightedRuneFromPool(runePool);
          targetRealm.runes[rPick.id] = (targetRealm.runes[rPick.id] || 0) + 1;
          if (!targetRealm.grailRunes.includes(rPick.id)) targetRealm.grailRunes.push(rPick.id);
          sRunes++; rg.runes++;
          if (rPick.order >= 23) { sHigh++; rg.highRunes++; }
        }

        const offHellScale = sl.difficulty === 'hell' ? 0.0085 : (sl.difficulty === 'nightmare' ? 0.055 : 0.16);
        const pUniq = Math.min(0.15, 1 - Math.pow(1 - 0.0045 * offHellScale * ev.route.uniqMult * effMfMult * ev.horkMult, scale));
        if (sUniq < 6 && uniqPool.length > 0 && Math.random() < pUniq) {
          const uDef = rollWeightedUniqueFromPool(uniqPool);
          if (uDef && Math.random() < getUniqueGrailRarityTier(uDef).gate) {
            const lp = sLvl >= 50 && Math.random() < (0.22 + ev.route.lpBonus) ? randInt(1, sLvl >= 75 ? 3 : 2) : 0;
            const item = createItemFromUnique(uDef.id, false, lp);
            ChronicleRuntime.registerLedgerItem(item, rKey, `shared:${rKey}:stash`);
            if (!targetRealm.grailUniques.includes(uDef.id)) targetRealm.grailUniques.push(uDef.id);
            sUniq++; rg.uniques++;
            if (lp > 0) { sLp++; rg.lpUniques++; }
          }
        }

        // P1-4 离线同步产出职业绿色套装 (SET_ITEMS) 与赫拉迪姆终局宝珠 (HORADRIC_JEWELS) —— 严格同步 600h 圣杯长线曲线！
        if (!targetRealm.jewels) targetRealm.jewels = {};
        const eligibleSetPool = SET_ITEMS.filter(si => (si.qlvl || 55) <= maxUniqQlvl);
        const pSet = Math.min(0.15, 1 - Math.pow(1 - 0.0042 * offHellScale * ev.route.uniqMult * effMfMult, scale));
        if ((rg.sets || 0) < 6 && eligibleSetPool.length > 0 && Math.random() < pSet) {
          const sDef = rollWeightedSetFromPool(eligibleSetPool);
          if (sDef && Math.random() < getSetGrailRarityTier(sDef).gate) {
            const sItem = createItemFromSet(sDef.id, false);
            ChronicleRuntime.registerLedgerItem(sItem, rKey, `shared:${rKey}:stash`);
            if (!targetRealm.grailSets.includes(sDef.id)) targetRealm.grailSets.push(sDef.id);
            rg.sets = (rg.sets || 0) + 1;
          }
        }
        if (sl.difficulty === 'hell' && sLvl >= 78) {
          if (!Array.isArray(targetRealm.customJewels)) targetRealm.customJewels = [];
          const pJwl = Math.min(0.05, 1 - Math.pow(1 - 0.00032 * ev.route.uniqMult, scale));
          if (Math.random() < pJwl && targetRealm.customJewels.length < 60) {
            const jr = Math.random();
            const ksPool = HORADRIC_JEWELS.filter(j => j.tier === 'keystone');
            const uPool = HORADRIC_JEWELS.filter(j => j.tier !== 'keystone');
            const rolledOffJwl = jr < 0.84
              ? rollProceduralRareJewel()
              : rollVariableHoradricJewel((sLvl >= 85 && jr >= 0.965 && ksPool.length > 0) ? ksPool[randInt(0, ksPool.length - 1)] : uPool[randInt(0, uPool.length - 1)]);
            targetRealm.customJewels.unshift(rolledOffJwl);
            rg.jewels = (rg.jewels || 0) + 1;
          }
        }
        if (sLvl >= 55) {
          const pWs = Math.min(0.38, 1 - Math.pow(1 - 0.0042 * ev.route.wsMult, scale));
          if (Math.random() < pWs) { sWs++; rg.ws++; }
        }

        if (sl.difficulty === 'hell' && sLvl >= 75) {
          const pKey = Math.min(0.14, 1 - Math.pow(1 - ev.route.keyRate * 0.022, scale));
          if (Math.random() < pKey) {
            const kType = ev.route.keyPool === 'mixed' ? ['terror', 'hate', 'destruction'][randInt(0, 2)] : ev.route.keyPool;
            targetRealm.pandemonium.keys[kType] = (targetRealm.pandemonium.keys[kType] || 0) + 1;
            rg.keys[kType] += 1;
            sKeys += 1;
          }
        }
      }

      // 离线刷怪经验同步推进（v66 严格读取角色当前驻留地图节点真实等级与巴尔通关TZ门禁，高等级停在低级图挂机享 0 经验压制！）
      if ((sl.level || 85) < 99) {
        const hellOathOff = ChronicleRuntime.getActiveHellTormentSpec(sl);
        let remWaves = waves;
        while (remWaves > 0 && sl.level < 99) {
          const stepWaves = Math.min(remWaves, 25);
          remWaves -= stepWaves;
          const curL = sl.level || 1;
          const nodeInfo = ChronicleRuntime.resolveSlotEffectiveNodeLevel(sl);
          const estMlvl = nodeInfo.effMlvl;
          const effPen = ChronicleRuntime.calcLevelXpEfficiency(curL, estMlvl);
          if (effPen <= 0) break;
          const paceMultOff = typeof ChronicleRuntime.calcXpPaceForLevel === 'function' ? ChronicleRuntime.calcXpPaceForLevel(curL) : (ChronicleRuntime.XP_PACE_GLOBAL_MULT || 0.88);
          const waveBaseXp = (18 + Math.pow(Math.max(1, estMlvl), 1.48) * 1.85) * paceMultOff * 4.4;
          const tzMult = nodeInfo.isTz ? 1.35 : 1.0;
          const addXp = Math.round(stepWaves * waveBaseXp * effPen * tzMult * (hellOathOff.xpBonusMult || 1.0));
          if (addXp <= 0) break;
          sl.xp = (sl.xp || 0) + addXp;
          while (sl.level < 99) {
            const req = ChronicleRuntime.calcXpRequiredForLevel(sl.level);
            if (sl.xp < req) break;
            sl.xp -= req;
            sl.level += 1;
          }
        }
      }

      const sGold = Math.max(250, Math.round(waves * (32 + sLvl * 15) * ev.horkMult));
      targetRealm.materials.gold = (targetRealm.materials.gold || 0) + sGold;
      targetRealm.materials.arcane_dust = (targetRealm.materials.arcane_dust || 0) + sDust;
      targetRealm.materials.blacksmith_shard = (targetRealm.materials.blacksmith_shard || 0) + sShards;
      targetRealm.materials.worldstone_shard = (targetRealm.materials.worldstone_shard || 0) + sWs;
      rg.dust += sDust;
      rg.shards += sShards;

      slotCards.push({ sl, ev, skipped: false, waves, activeSec, hcBailoutMsg, runes: sRunes, highRunes: sHigh, uniques: sUniq, lpUniques: sLp, dust: sDust, ws: sWs, keysSum: sKeys });
    }

    // 将更新后的分区账本重新投射回当前激活角色内存并原子写入 IndexedDB
    ChronicleRuntime.loadSlotIntoLiveGame(ChronicleRuntime.activeSlotId, true);
    ChronicleRuntime.flushToIdb(true);
    SoundFx.uniqueDrop();

    const hrsLabel = cappedSec >= 3600 ? `${(cappedSec / 3600).toFixed(1)} 小时` : `${cappedSec} 秒`;
    this.lastReportHtml = `
      <div class="p-3 rounded-lg bg-emerald-950/35 border border-emerald-600/50 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1 font-bold text-emerald-200">
          <span>★ 多角色并行蒙特卡洛推演完成（模拟时长：${hrsLabel}${forceHcStressTest ? ' · 高压越级HC熔断压测' : ''}）</span>
          <span class="text-[11px] mono-num text-amber-300">已按软核/专家级物理分区分别落盘</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] mono-num">
          ${Object.entries(realmGains).map(([rk, g]) => `
            <div class="p-2.5 rounded bg-black/70 border ${rk.startsWith('hardcore') ? 'border-red-700/60' : 'border-emerald-700/60'} space-y-0.5">
              <div class="font-bold ${rk.startsWith('hardcore') ? 'text-red-300' : 'text-emerald-300'}">${g.label}</div>
              <div>· 符文 +${g.runes} (高号≥23# +${g.highRunes}) · 暗金 +${g.uniques} (LP +${g.lpUniques}) · 绿装 +${g.sets || 0} · 宝珠 +${g.jewels || 0}</div>
              <div>· 红门三钥 +${g.keys.terror}/${g.keys.hate}/${g.keys.destruction} · 世界石 +${g.ws} · 粉尘 +${g.dust}</div>
            </div>
          `).join('')}
        </div>
        <div class="space-y-1.5 pt-1">
          ${slotCards.map(c => c.skipped ? `
            <div class="p-2 rounded bg-stone-950/90 border border-stone-800 text-[11px] text-stone-500">
              ✝ [${c.sl.heroName}] 已载入英灵殿永久封存，不参与后台挂机。
            </div>
          ` : `
            <div class="p-2 rounded bg-stone-900/90 border ${c.hcBailoutMsg ? 'border-amber-500/80' : 'border-stone-800'} text-[11px] mono-num space-y-1">
              <div class="flex flex-wrap justify-between gap-1">
                <span class="font-bold text-amber-100">${c.sl.realm === 'hardcore' ? '[HC]' : '[SC]'} ${c.sl.heroName} → ${c.ev.route.name.split(' · ')[0]}</span>
                <span class="text-sky-300">清场 ${c.waves.toLocaleString()} 波 (${c.ev.effTtk}s/波${c.ev.horkMult > 1 ? ` · 苦修挖尸×${c.ev.horkMult}` : ''})</span>
              </div>
              <div class="text-stone-300">产出：符文 +${c.runes} · 未鉴定暗金 +${c.uniques} · 红门钥匙 +${c.keysSum} · 粉尘 +${c.dust}</div>
              ${c.hcBailoutMsg ? `<div class="text-amber-300 font-semibold">🛡 [HC 零冤死熔断生效] ${c.hcBailoutMsg}</div>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    if (isAutoBackgroundCatchup) {
      pushLog(`Web Worker 后台唤醒追帧：自动完成离线 ${hrsLabel} 多角色并行结算！`, 'text-sky-300 font-bold');
      showToast(`后台切回自动补偿 ${hrsLabel} 多角色并行挂机收益！`, 'gold');
      renderAll();
    } else {
      this.renderOfflineModalContent();
      renderAll();
    }
  },

};
