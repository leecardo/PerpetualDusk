import { validatePhantomBuildShareCodeV3 } from '../v3/grailAndCodexProjections';
import { createFreshDomainSnapshotV3 } from '../v3/saveProtocol';
/**
 * Web Worker Anti-Throttle 25fps Clock (with Spiral-of-Death Circuit Breaker),
 * Parallel Multi-Slot Offline Monte Carlo Solver & Nephalem Phantom Build-Code Engine.
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  BASES, RUNES, UNIQUES, SET_ITEMS, MASTERY_DEFS, MERC_ARCHETYPES, DIFFICULTY_TIERS,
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
  calcEffectiveSetMf, calcDeliriumMetrics, scoreItemForLockbox,
  sampleBinomialCount, stochasticRound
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
import { getSecondaryDoctrineV2 } from '../v2';

export function simulateOfflineTwoHours() {
  // v86 修复 #1：顶栏离线按钮仅打开离线派遣与领取中心（不自动白发 2 小时收益）；无 UI 钩子时执行纯只读沙盒推演（0 存档写入）
  const openModal = getUiHooks().openStage8DispatchModal;
  if (typeof openModal === 'function' && openModal(0)) {
    return null;
  }
  return Stage8Runtime.executeParallelMonteCarlo(2 * 3600, false, false);
}

export function exportCurrentBuildCode(): string {
  if (ChronicleRuntime.v3Session && ChronicleRuntime.hasActiveCharacter()) {
    const encoded = ChronicleRuntime.v3Session.encodeShareCodePD31();
    if (encoded && encoded.shareCode) {
      getUiHooks().onBuildCodeGenerated(encoded.shareCode);
      showToast(`已导出 V3 标准 PD3.1 构筑分享码并复制到剪贴板！`, 'gold');
      return encoded.shareCode;
    }
  }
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
  const trimmed = String(rawCode ?? '').trim();
  if (trimmed.length > 0) {
    if (!ChronicleRuntime.v3Session && (trimmed.startsWith('PD-BUILD-') || trimmed.startsWith('D2R-IDLE-'))) {
      try {
        const b64 = trimmed.replace(/^(PD-BUILD-|D2R-IDLE-)/, '');
        const obj = JSON.parse(decodeBase64Utf8(b64));
        if (!obj || typeof obj !== 'object' || !obj.name) {
          showToast('构建码缺少必要名号字段，未清空当前输入。', 'warn');
          return { ok: false, errorReasonZh: '构建码缺少必要名号字段（输入已保留）。' };
        }
        parsed = obj;
      } catch {
        showToast('构建码格式无效，未清空当前输入，请检查后重试。', 'warn');
        return { ok: false, errorReasonZh: '构建码 Base64 或 JSON 格式无效（输入已保留）。' };
      }
    } else {
      const refSnap = ChronicleRuntime.v3Session
        ? ChronicleRuntime.v3Session.getDomainSnapshot()
        : createFreshDomainSnapshotV3({ accountId: 'local_pioneer', domain: 'normal', masterSeed: 0x51a7c301 });
      const v3Check = validatePhantomBuildShareCodeV3(trimmed, refSnap);
      if ('userMessageZh' in v3Check) {
        showToast(v3Check.userMessageZh, 'warn');
        return { ok: false, errorReasonZh: v3Check.userMessageZh };
      }
      const mName = MASTERY_DEFS[v3Check.primaryMastery]
        ? MASTERY_DEFS[v3Check.primaryMastery].name
        : v3Check.primaryMastery;
      parsed = {
        name: `${v3Check.heroTitle}·${mName}`,
        lvl: 92,
        pri: v3Check.primaryMastery,
        merc: '契约随从',
        hp: 2150,
        sk: 16,
        ias: 45,
        fcr: 45,
        dr: 24,
      };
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
    tz_sanctuary:      { id: 'tz_sanctuary', name: '混沌避难所 · 恐怖地带 (TC87暗金/特绿/世界石)', recPower: 100, waveHp: 108000, runeMult: 1.15, uniqMult: 1.65, wsMult: 1.65, keyPool: 'mixed', keyRate: 0.030 },
    countess_tower:    { id: 'countess_tower', name: '遗忘高塔五层 · 女伯爵 (符文×2.35/恐惧钥)', recPower: 72, waveHp: 78000, runeMult: 2.35, uniqMult: 0.80, wsMult: 1.0, keyPool: 'terror', keyRate: 0.075 },
    nihlathak_halls:   { id: 'nihlathak_halls', name: '痛苦之厅 · 尼拉塞克 (高危尸爆/毁灭钥专产)', recPower: 128, waveHp: 124000, runeMult: 1.20, uniqMult: 1.25, wsMult: 1.40, keyPool: 'destruction', keyRate: 0.085 },
    travincal_council: { id: 'travincal_council', name: '崔凡克议会 · 苦修圣地 (挖尸双抽×1.55/高号符文)', recPower: 95, waveHp: 96000, runeMult: 1.75, uniqMult: 1.20, wsMult: 1.2, keyPool: 'hate', keyRate: 0.050 }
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
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.lastLiveHeartbeatAtMs = Date.now();
      }
      this.recentJitters.push(Math.abs(deltaMs - stepMs));
      if (this.recentJitters.length > 30) this.recentJitters.shift();
    }

    // 螺旋死亡熔断保护（Spiral-of-Death Guard）：后台挂起 > 3秒切回时通过单调离线账本核定真实未结算时长，杜绝与 visibilitychange 双重发奖
    if (deltaMs > this.spiralCutoffMs) {
      this.catchUpCount += 1;
      this.accumulatorMs = 0;
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now());
        if (ChronicleRuntime.getUnclaimedOfflineSeconds() >= 5) {
          this.claimRealOfflineRewards();
        }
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

  withSlotSnapshot<T>(slot: any, fn: () => T): T {
    const cr = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime : null;
    const isCurrent = Boolean(cr && slot && slot.slotId === cr.activeSlotId);
    if (isCurrent || !cr || !slot) {
      return fn();
    }

    const prevActiveSlotId = cr.activeSlotId;
    const prevArcaneHeat = cr.arcaneHeat;
    const prevEquipped = Game.equipped;
    const prevActiveWeaponSet = Game.activeWeaponSet;
    const prevMercType = Game.mercType;
    const prevMercAura = Game.mercAura;
    const prevSunderEnabled = Game.sunderEnabled;
    const prevAtlasRanks = Game.atlasRanks;
    const prevGrail = Game.grail;
    const prevCombat = Game.combat;
    const hasStage6 = typeof Stage6Runtime !== 'undefined';
    const prevPlacedCharms = hasStage6 ? Stage6Runtime.placedCharms : null;
    const prevCarriesCube = hasStage6 ? Stage6Runtime.carriesCubeInBag : true;
    const hasStage7 = typeof Stage7Runtime !== 'undefined';
    const prevSpecialEnc = hasStage7 ? Stage7Runtime.activeSpecialEncounter : null;
    const prevArcaneWardTicks = hasStage7 ? Stage7Runtime.arcaneWardTicks : 0;
    const prevHeroAmplifyTicks = hasStage7 ? Stage7Runtime.heroAmplifyTicks : 0;

    const alreadyInSlots = Array.isArray(cr.slots) && cr.slots.some((s: any) => s && s.slotId === slot.slotId);
    const prevInitialized = cr.initialized;

    try {
      if (!alreadyInSlots && Array.isArray(cr.slots)) {
        cr.slots.push(slot);
      }
      cr.initialized = true;
      cr.activeSlotId = slot.slotId;
      cr.arcaneHeat = 0;

      const snapshotEq: Record<string, any> = {
        weapon: null, helm: null, armor: null, shield: null,
        alt_weapon: null, alt_shield: null, amulet: null, belt_eq: null,
        gloves: null, boots: null, ring: null, ring_2: null,
        merc_weapon: null, merc_helm: null, merc_armor: null,
      };
      const eqPrefix = `char:${slot.slotId}:equipped:`;
      for (const it of Object.values<any>(cr.itemsLedger || {})) {
        if (it && typeof it.ownerScope === 'string' && it.ownerScope.startsWith(eqPrefix)) {
          const part = it.ownerScope.slice(eqPrefix.length);
          if (part in snapshotEq) snapshotEq[part] = it;
        }
      }
      Game.equipped = snapshotEq;
      Game.activeWeaponSet = slot.activeWeaponSet || 1;
      const resolvedMercType = slot.mercType || (
        (slot.primaryMastery === 'necrotic_artifice' || slot.primaryMastery === 'primal_druid') ? 'act3_ironwolf'
          : (slot.primaryMastery === 'valkyrie_ranger') ? 'act5_barbarian'
          : (slot.primaryMastery === 'zealot_penitent' || slot.primaryMastery === 'shadow_assassin') ? 'act1_rogue'
          : 'act2_desert'
      );
      Game.mercType = resolvedMercType;
      Game.mercAura = slot.mercAura || MERC_ARCHETYPES[resolvedMercType]?.stances?.[0]?.[0] || 'might';

      const rKey = `${slot.realm || 'softcore'}:${slot.seasonId || 'standard'}`;
      const realmObj = cr.realms ? cr.realms[rKey] : null;
      if (realmObj) {
        if (realmObj.atlasRanks) Game.atlasRanks = { ...realmObj.atlasRanks };
        Game.grail = {
          uniques: new Set(realmObj.grailUniques || []),
          sets: new Set(realmObj.grailSets || []),
          runewords: new Set(realmObj.grailRunewords || []),
          runes: new Set(realmObj.grailRunes || []),
        };
      } else if (prevGrail) {
        Game.grail = {
          uniques: new Set(prevGrail.uniques || []),
          sets: new Set(prevGrail.sets || []),
          runewords: new Set(prevGrail.runewords || []),
          runes: new Set(prevGrail.runes || []),
        };
      }

      if (hasStage6) {
        Stage6Runtime.carriesCubeInBag = slot.charmState ? (slot.charmState.carriesCubeInBag !== false) : true;
        Stage6Runtime.placedCharms = (slot.charmState && Array.isArray(slot.charmState.placedCharms))
          ? slot.charmState.placedCharms
          : Stage6Runtime.buildDefaultPlacedCharmsForSlot(slot);
        Game.sunderEnabled = Stage6Runtime.hasPlacedSunderCharm();
      } else {
        Game.sunderEnabled = Boolean(slot.sunderEnabled);
      }

      Game.combat = {
        ...(prevCombat || {}),
        chillingArmorTicks: 0,
        gravityWardTicks: 0,
        shadowFadeTicks: 0,
        feralRageTicks: 0,
        battleCryBuffTicks: 0,
        holyShieldBuffTicks: 0,
        inquisitorSealTicks: 0,
        heroChillTicks: 0,
        consecrationTicks: 0,
        heroCurses: { amplify: 0, decrepify: 0, lower_resist: 0, blood_mana: 0 },
        enemies: [],
        merc: { ...(prevCombat?.merc || {}), hp: 1, maxHp: 1 },
      };
      if (hasStage7) {
        Stage7Runtime.activeSpecialEncounter = null;
        Stage7Runtime.arcaneWardTicks = 0;
        Stage7Runtime.heroAmplifyTicks = 0;
      }

      return fn();
    } finally {
      if (!alreadyInSlots && Array.isArray(cr.slots)) {
        const idx = cr.slots.indexOf(slot);
        if (idx >= 0) cr.slots.splice(idx, 1);
      }
      cr.initialized = prevInitialized;
      cr.activeSlotId = prevActiveSlotId;
      cr.arcaneHeat = prevArcaneHeat;
      Game.equipped = prevEquipped;
      Game.activeWeaponSet = prevActiveWeaponSet;
      Game.mercType = prevMercType;
      Game.mercAura = prevMercAura;
      Game.sunderEnabled = prevSunderEnabled;
      Game.atlasRanks = prevAtlasRanks;
      Game.grail = prevGrail;
      Game.combat = prevCombat;
      if (hasStage6) {
        Stage6Runtime.placedCharms = prevPlacedCharms;
        Stage6Runtime.carriesCubeInBag = prevCarriesCube;
      }
      if (hasStage7) {
        Stage7Runtime.activeSpecialEncounter = prevSpecialEnc;
        Stage7Runtime.arcaneWardTicks = prevArcaneWardTicks;
        Stage7Runtime.heroAmplifyTicks = prevHeroAmplifyTicks;
      }
    }
  },

  evaluateSlotForRoute(slot, forceHighRiskHcTest = false) {
    const routeId = forceHighRiskHcTest && slot.realm === 'hardcore'
      ? 'nihlathak_halls'
      : this.ensureSlotDefaultRoute(slot);
    const route = this.FARM_ROUTES[routeId];

    const snap = this.withSlotSnapshot(slot, () => {
      const st = getHeroAggregatedStats();
      const castF = calcMasteryActionFrames('chain_light', st, true);
      const skTotal = getEffectiveHeroSkillBonus(st, slot);
      const ehp = st.maxHp;
      const rL = st.uncapped_lightning_resist ?? st.lightning_resist ?? 65;
      const rF = st.uncapped_fire_resist ?? st.fire_resist ?? 65;
      const rC = st.uncapped_cold_resist ?? st.cold_resist ?? 65;
      const rP = st.uncapped_poison_resist ?? st.poison_resist ?? 65;
      const minTri = Math.min(rL, rF, rC);
      const uncappedRes = Math.round(minTri * 0.65 + ((rL + rF + rC + rP) / 4) * 0.35);
      const baseWeakenOff = Math.min(25, Math.max(0, st.enemy_dmg_weaken_pct || 0));
      let avgWeakenOff = baseWeakenOff;
      if (slot && slot.secondaryMastery && ((st.sec_cross_skill_rank || 0) > 0 || (st.sec_allocated_total || 0) >= 6)) {
        const csOff = getSecondaryDoctrineV2(slot.secondaryMastery, st.sec_doctrine || 'A')?.crossSkill;
        if (csOff?.weaken) {
          const cdrOff = Math.min(0.55, (st.cross_skill_cdr_pct || 0) / 100);
          const periodOff = Math.max(28, Math.round(csOff.baseCooldownTicks * (1 - cdrOff)));
          const upOff = Math.min(1, csOff.weaken.durationTicks / periodOff);
          const actW = Math.min(25, Math.max(baseWeakenOff, csOff.weaken.pct));
          avgWeakenOff = baseWeakenOff + (actW - baseWeakenOff) * upOff;
        }
      }
      const drPct = Math.min(60, (st.damage_reduced_pct || 0) + Math.round(avgWeakenOff * 0.75));
      const mfPct = st.magic_find || 120;
      const pierce = (st.enemy_light_res_pierce || 0) + Math.round((st.pierce_arrow_pct || 0) * 0.45) || 35;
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
      const martialPowerMult = Math.min(4.5, wepBoost * critCbBoost);
      const extraSurvBonus = ((st.est_evade_pct || 18) * 0.0025) + ((st.cannot_be_frozen || 0) > 0 ? 0.06 : 0);
      const mp = getMobilityProfile(st);
      const mobSpeedDiv = mp.hasTeleport
        ? (1 + Math.max(0.14, (16 - mp.transitFrames) * 0.03))
        : (mp.frw >= 15 || mp.hasShadowAmbush ? 1.14 : 1.0);
      const effSunder = Boolean(Game.sunderEnabled);
      const resolvedMercType = Game.mercType || slot.mercType;
      return { castF, skTotal, ehp, uncappedRes, drPct, mfPct, pierce, martialPowerMult, extraSurvBonus, mobSpeedDiv, effSunder, resolvedMercType };
    });

    const castF = snap.castF;
    const skTotal = snap.skTotal;
    let ehp = snap.ehp;
    let uncappedRes = snap.uncappedRes;
    let drPct = snap.drPct;
    const mfPct = snap.mfPct;
    const pierce = snap.pierce;
    const martialPowerMult = snap.martialPowerMult;
    const extraSurvBonus = snap.extraSurvBonus;
    const mobSpeedDiv = snap.mobSpeedDiv;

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
    const mercDpsBonus = snap.resolvedMercType === 'act1_rogue' ? 1.18 : (snap.resolvedMercType === 'act3_ironwolf' ? 1.16 : 1.10);
    const pierceMult = (snap.effSunder ? 1.20 : 0.95) * (1 + pierce * 0.005) * mercDpsBonus;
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
    const mercSurv = snap.resolvedMercType === 'act5_barbarian' ? 0.16 : (snap.resolvedMercType === 'act3_ironwolf' ? 0.12 : 0.06);
    const survivalScore = Number(Math.max(0.22, Math.min(1.45, ((ehpScore + resBonus + masterySurv + mercSurv + extraSurvBonus) * 100) / effRecPower)).toFixed(2));

    const horkMult = slot.primaryMastery === 'zealot_penitent'
      ? (routeId === 'travincal_council' ? 1.55 : 1.38)
      : 1.0;

    const underGeared = survivalScore < 0.78;
    const scPenalty = (slot.realm === 'softcore' && underGeared) ? (1 + (0.82 - survivalScore) * 0.9) : 1.0;
    const effTtk = Number(((rawTtk / mobSpeedDiv) * scPenalty).toFixed(2));

    return { route, routeId, castF, estDps, survivalScore, horkMult, effTtk, mfPct, underGeared };
  },

  claimRealOfflineRewards() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) {
      return { claimed: false, claimedSec: 0 };
    }
    ChronicleRuntime.accrueOfflineSecondsFromClockGap(Date.now());
    const availSec = ChronicleRuntime.getUnclaimedOfflineSeconds();
    if (availSec < 5) {
      showToast('当前暂无待领取的真实离线挂机时长（切后台或关闭游戏重进后将自动累计可领时长）', 'info');
      return { claimed: false, claimedSec: 0 };
    }
    return this.executeParallelMonteCarlo(availSec, true, false);
  },

  executeParallelMonteCarlo(durationSec, isAutoBackgroundCatchup = false, forceHcStressTest = false) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return null;
    ChronicleRuntime.captureLiveGameIntoActiveSlot();

    // v86 修复 #1：严格隔离【真实离线收益领取】与【沙盒无损推演/12h压测】
    // - 任何手动推演/12h压测 (isAutoBackgroundCatchup === false || forceHcStressTest === true) 强制运行在 dryRun 纯沙盒预演模式，100% 零存档写入！
    // - 真实离线结算 (isAutoBackgroundCatchup === true && !forceHcStressTest) 必须且只能原子扣减 ChronicleRuntime.unclaimedOfflineSeconds，绝不允许重复领取！
    const isDryRun = Boolean(!isAutoBackgroundCatchup || forceHcStressTest);
    const maxHrs = getGrailBonuses().offlineCapHours || 72;
    let authorizedSec = Math.min(Math.max(0, Number(durationSec) || 0), maxHrs * 3600);
    if (!isDryRun) {
      authorizedSec = ChronicleRuntime.consumeUnclaimedOfflineSeconds(authorizedSec);
      if (authorizedSec <= 0) {
        return { dryRun: true, claimed: false, claimedSec: 0, slotCards: [], realmGains: {} };
      }
    }
    const cappedSec = authorizedSec;

    const realmGains: Record<string, any> = {};
    const ensureRealmGainBucket = (rKey, realm, seasonId) => {
      if (!realmGains[rKey]) {
        const isPure = (seasonId || 'standard').startsWith('pioneer');
        const label = isPure
          ? `🔥 纯净开荒${realm === 'hardcore' ? '专家箱 (HC赛季域)' : '公共箱 (SC赛季域)'}`
          : (realm === 'hardcore' ? '专家级独立大箱子 (HC隔离域)' : '软核公共大箱子 (SC共享域)');
        realmGains[rKey] = { label, runes: 0, highRunes: 0, uniques: 0, sets: 0, jewels: 0, dust: 0, shards: 0, ws: 0, keys: { terror: 0, hate: 0, destruction: 0 } };
      }
      return realmGains[rKey];
    };
    const slotCards = [];

    for (const sl of ChronicleRuntime.slots) {
      const sId = sl.seasonId || 'standard';
      const rKey = `${sl.realm}:${sId}`;
      if (!isDryRun && !ChronicleRuntime.realms[rKey]) {
        ChronicleRuntime.realms[rKey] = sId.startsWith('pioneer')
          ? ChronicleRuntime.buildPureZeroLegacyRealm(sl.realm, sId)
          : ChronicleRuntime.buildFreshRealm(sl.realm);
      }
      const targetRealm = ChronicleRuntime.realms[rKey] || null;
      if (!isDryRun && targetRealm && !targetRealm.pandemonium) {
        const isPure = sId.startsWith('pioneer');
        targetRealm.pandemonium = {
          keys: isPure ? { terror: 0, hate: 0, destruction: 0 } : { terror: 1, hate: 1, destruction: 1 },
          organs: { horn: 0, eye: 0, brain: 0 }, openedMiniPortals: [], worldEventPct: 0, ubersSlain: 0, dcloneSlain: 0
        };
      }
      if (!isDryRun && targetRealm && !Array.isArray(targetRealm.grailSets)) targetRealm.grailSets = [];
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
        activeSec = Math.max(Math.min(cappedSec, 60), Math.round(cappedSec * safeFrac));
        if (activeSec < cappedSec) {
          const curDag = Array.isArray(sl.dagNodes) ? (sl.dagNodes.find(n => n.nodeId === sl.currentNodeId) || null) : null;
          const safeNodeId = ChronicleRuntime.resolveSameActSafeRetreatNodeId(sl, curDag, true, !isDryRun);
          const safeNodeObj = Array.isArray(sl.dagNodes) ? sl.dagNodes.find(n => n.nodeId === safeNodeId) : null;
          const safeName = safeNodeObj ? safeNodeObj.name : '同幕安全营地';
          hcBailoutMsg = `第 ${Math.max(1, Math.round(activeSec / 60))} 分钟遭遇【信念+尸爆】高危精英尖刺（生存分 ${ev.survivalScore} < 0.78），Gambit ${isDryRun ? '预计将' : '自动'}捏碎回城卷轴退回【${safeName}】安全待命（0阵亡）！`;
          if (!isDryRun) {
            sl.currentNodeId = safeNodeId;
            rechargeTeleportItemsAtCamp();
          }
        }
      }

      // v86 修复 #2：采用无偏随机取整波次 + 严格分段不变的精确二项分布采样 sampleBinomialCount(waves, p)，彻底消除 300 桶截断导致的“12次×1h 远多于 1次×12h”失真！
      const slotPp = Math.max(1, sl.playersCount || 1);
      const ppClearSlowdown = 1 + (slotPp - 1) * 0.22;
      const ppDropBoost = 1 + (slotPp - 1) * 0.34;
      const exactWaves = Math.max(0, (activeSec / (ev.effTtk * ppClearSlowdown)) * ppDropBoost);
      const waves = stochasticRound(exactWaves);
      const effMfMult = 1 + Math.floor((ev.mfPct * 250) / (ev.mfPct + 250)) / 100;

      // v86 修复 #3：离线符文池、暗金池、套装池、宝珠与钥匙同时受【当前难度硬上限】与【角色实际驻留地图怪物等级 + 底材阶梯】双重约束！
      const slotDiffSpec = ensureSlotDifficultyFields(sl);
      const diffIdOff = slotDiffSpec.id || 'normal';
      const nodeInfoOff = ChronicleRuntime.resolveSlotEffectiveNodeLevel(sl);
      const diffZoneCap = diffIdOff === 'normal' ? 43 : (diffIdOff === 'nightmare' ? 66 : 99);
      const effZoneMlvl = Math.max(2, Math.min(diffZoneCap, nodeInfoOff.effMlvl || (diffIdOff === 'normal' ? 24 : (diffIdOff === 'nightmare' ? 52 : 85))));
      const zoneRuneCap = effZoneMlvl < 36 ? 12 : (effZoneMlvl < 68 ? 21 : 33);
      const maxRuneOrder = Math.min(slotDiffSpec.maxRuneOrder || 12, zoneRuneCap);
      const runePool = RUNES.filter(r => r.order <= maxRuneOrder);

      const maxBaseQlvlOff = Math.min(99, effZoneMlvl + 6);
      const isBaseAllowedOff = (bKey: string) => {
        const bObj = BASES[bKey];
        if (!bObj) return false;
        if (bObj.slot === 'amulet') return bObj.id === 'amulet_base';
        if (bObj.slot === 'ring') return effZoneMlvl >= 68 ? true : (bObj.id === 'ring_base');
        if (String(bObj.slot || '').startsWith('merc_') && effZoneMlvl < 10) return false;
        return (bObj.qlvl || 10) <= maxBaseQlvlOff;
      };
      const maxUniqQlvl = effZoneMlvl + 5;
      const uniqPool = UNIQUES.filter(u => !u.isMonsterInfrequent && !u.isWt3PinnacleRelic && isBaseAllowedOff(u.baseId) && (u.qlvl || 10) <= maxUniqQlvl);
      const eligibleSetPool = SET_ITEMS.filter(si => isBaseAllowedOff(si.baseId) && (si.qlvl || 55) <= effZoneMlvl + 6);

      let sRunes = 0, sHigh = 0, sUniq = 0, sWs = 0, sKeys = 0;
      let sDust = stochasticRound(waves * 0.48 * ev.horkMult);
      const sShards = stochasticRound(waves * 0.16 * ev.horkMult);
      let sGold = stochasticRound(waves * (32 + effZoneMlvl * 15) * ev.horkMult);

      const atlasRuneMultOff = 1 + ((targetRealm?.atlasRanks?.at_rune_echo ?? Game.atlasRanks?.at_rune_echo ?? 0) * 0.35);
      const pRunePerWave = Math.min(0.45, 0.0042 * ev.route.runeMult * ev.horkMult * atlasRuneMultOff);
      const runeHits = runePool.length > 0 ? sampleBinomialCount(waves, pRunePerWave) : 0;
      for (let ri = 0; ri < runeHits; ri++) {
        const rPick = rollWeightedRuneFromPool(runePool);
        if (!isDryRun && targetRealm) {
          targetRealm.runes[rPick.id] = (targetRealm.runes[rPick.id] || 0) + 1;
          if (!targetRealm.grailRunes.includes(rPick.id)) targetRealm.grailRunes.push(rPick.id);
        }
        sRunes++; rg.runes++;
        if (rPick.order >= 23) { sHigh++; rg.highRunes++; }
      }

      const offHellScale = diffIdOff === 'hell' ? 0.0085 : (diffIdOff === 'nightmare' ? 0.035 : 0.082);
      const pUniqPerWave = Math.min(0.25, 0.0045 * offHellScale * ev.route.uniqMult * effMfMult * ev.horkMult);
      const uniqTriggers = uniqPool.length > 0 ? sampleBinomialCount(waves, pUniqPerWave) : 0;
      let curSharedStashCnt = !isDryRun
        ? Object.values(ChronicleRuntime.itemsLedger || {}).filter((it: any) => it && it.ownerScope === `shared:${rKey}:stash`).length
        : 0;
      for (let ui = 0; ui < uniqTriggers; ui++) {
        const uDef = rollWeightedUniqueFromPool(uniqPool);
        if (uDef && Math.random() < getUniqueGrailRarityTier(uDef).gate) {
          if (!isDryRun && targetRealm) {
            if (curSharedStashCnt < 160) {
              const item = createItemFromUnique(uDef.id, false);
              ChronicleRuntime.registerLedgerItem(item, rKey, `shared:${rKey}:stash`);
              curSharedStashCnt += 1;
            } else {
              sDust += 12;
              sGold += 1800;
            }
            if (!targetRealm.grailUniques.includes(uDef.id)) targetRealm.grailUniques.push(uDef.id);
          }
          sUniq++; rg.uniques++;
        }
      }

      const pSetPerWave = Math.min(0.25, 0.0042 * offHellScale * ev.route.uniqMult * effMfMult);
      const setTriggers = eligibleSetPool.length > 0 ? sampleBinomialCount(waves, pSetPerWave) : 0;
      for (let si = 0; si < setTriggers; si++) {
        const sDef = rollWeightedSetFromPool(eligibleSetPool);
        if (sDef && Math.random() < getSetGrailRarityTier(sDef).gate) {
          if (!isDryRun && targetRealm) {
            if (curSharedStashCnt < 160) {
              const sItem = createItemFromSet(sDef.id, false);
              ChronicleRuntime.registerLedgerItem(sItem, rKey, `shared:${rKey}:stash`);
              curSharedStashCnt += 1;
            } else {
              sDust += 10;
              sGold += 1500;
            }
            if (!targetRealm.grailSets.includes(sDef.id)) targetRealm.grailSets.push(sDef.id);
          }
          rg.sets = (rg.sets || 0) + 1;
        }
      }

      if (diffIdOff === 'hell' && effZoneMlvl >= 78) {
        if (!isDryRun && targetRealm && !Array.isArray(targetRealm.customJewels)) targetRealm.customJewels = [];
        const pJwlPerWave = Math.min(0.05, 0.00032 * ev.route.uniqMult);
        const jwlHits = sampleBinomialCount(waves, pJwlPerWave);
        for (let ji = 0; ji < jwlHits; ji++) {
          const jr = Math.random();
          const ksPool = HORADRIC_JEWELS.filter(j => j.tier === 'keystone');
          const uPool = HORADRIC_JEWELS.filter(j => j.tier !== 'keystone');
          const rolledOffJwl = jr < 0.84
            ? rollProceduralRareJewel()
            : rollVariableHoradricJewel((effZoneMlvl >= 85 && jr >= 0.965 && ksPool.length > 0) ? ksPool[randInt(0, ksPool.length - 1)] : uPool[randInt(0, uPool.length - 1)]);
          if (!isDryRun && targetRealm) {
            if (targetRealm.customJewels.length < 60) targetRealm.customJewels.unshift(rolledOffJwl);
            else sDust += 8;
          }
          rg.jewels = (rg.jewels || 0) + 1;
        }
      }

      if (diffIdOff !== 'normal' && effZoneMlvl >= 50) {
        const pWsPerWave = Math.min(0.38, 0.0042 * ev.route.wsMult);
        const wsHits = sampleBinomialCount(waves, pWsPerWave);
        sWs += wsHits;
        rg.ws += wsHits;
      }

      if (slotDiffSpec.allowUberKeys && diffIdOff === 'hell' && effZoneMlvl >= 75) {
        const pKeyPerWave = Math.min(0.14, ev.route.keyRate * 0.022);
        const keyHits = sampleBinomialCount(waves, pKeyPerWave);
        for (let ki = 0; ki < keyHits; ki++) {
          const kType = ev.route.keyPool === 'mixed' ? ['terror', 'hate', 'destruction'][randInt(0, 2)] : ev.route.keyPool;
          if (!isDryRun && targetRealm) {
            targetRealm.pandemonium.keys[kType] = (targetRealm.pandemonium.keys[kType] || 0) + 1;
          }
          rg.keys[kType] += 1;
          sKeys += 1;
        }
      }

      // 离线刷怪经验推进（dryRun 模式下绝不改写正式存档等级经验）
      if (!isDryRun && (sl.level || 85) < 99 && waves > 0) {
        const hellOathOff = ChronicleRuntime.getActiveHellTormentSpec(sl);
        let remWaves = waves;
        while (remWaves > 0 && sl.level < 99) {
          const stepWaves = Math.min(remWaves, 25);
          remWaves -= stepWaves;
          const curL = sl.level || 1;
          const estMlvl = nodeInfoOff.effMlvl;
          const effPen = ChronicleRuntime.calcLevelXpEfficiency(curL, estMlvl);
          if (effPen <= 0) break;
          const paceMultOff = typeof ChronicleRuntime.calcXpPaceForLevel === 'function' ? ChronicleRuntime.calcXpPaceForLevel(curL) : (ChronicleRuntime.XP_PACE_GLOBAL_MULT || 0.88);
          const waveBaseXp = (18 + Math.pow(Math.max(1, estMlvl), 1.48) * 1.85) * paceMultOff * 4.4;
          const tzMult = nodeInfoOff.isTz ? 1.35 : 1.0;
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

      if (!isDryRun && targetRealm) {
        targetRealm.materials.gold = (targetRealm.materials.gold || 0) + sGold;
        targetRealm.materials.arcane_dust = (targetRealm.materials.arcane_dust || 0) + sDust;
        targetRealm.materials.blacksmith_shard = (targetRealm.materials.blacksmith_shard || 0) + sShards;
        targetRealm.materials.worldstone_shard = (targetRealm.materials.worldstone_shard || 0) + sWs;
      }
      rg.dust += sDust;
      rg.shards += sShards;

      slotCards.push({ sl, ev, skipped: false, waves, activeSec, hcBailoutMsg, runes: sRunes, highRunes: sHigh, uniques: sUniq, dust: sDust, ws: sWs, keysSum: sKeys, maxRuneOrder, effZoneMlvl });
    }

    if (!isDryRun) {
      ChronicleRuntime.loadSlotIntoLiveGame(ChronicleRuntime.activeSlotId, true);
      ChronicleRuntime.flushToIdb(true);
      SoundFx.uniqueDrop();
    } else {
      SoundFx.socketClink();
    }

    const hrsLabel = cappedSec >= 3600 ? `${(cappedSec / 3600).toFixed(1)} 小时` : `${cappedSec} 秒`;
    const modeBannerCls = isDryRun ? 'bg-indigo-950/40 border-indigo-500/50' : 'bg-emerald-950/35 border-emerald-600/50';
    const modeTitleHtml = isDryRun
      ? `<span>🧪 沙盒无损推演预估（模拟时长：${hrsLabel}${forceHcStressTest ? ' · 高压越级HC熔断压测' : ''}）</span><span class="text-[11px] mono-num text-sky-300">纯只读测算 · 未写入正式存档</span>`
      : `<span>★ 真实离线挂机收益结算完成（已核销离线时长：${hrsLabel}）</span><span class="text-[11px] mono-num text-amber-300">已按软核/专家级物理分区落盘</span>`;
    this.lastReportHtml = `
      <div class="p-3 rounded-lg ${modeBannerCls} border space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-1 font-bold text-emerald-200">
          ${modeTitleHtml}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] mono-num">
          ${Object.entries(realmGains).map(([rk, g]) => `
            <div class="p-2.5 rounded bg-black/70 border ${rk.startsWith('hardcore') ? 'border-red-700/60' : 'border-emerald-700/60'} space-y-0.5">
              <div class="font-bold ${rk.startsWith('hardcore') ? 'text-red-300' : 'text-emerald-300'}">${g.label}</div>
              <div>· 符文 +${g.runes} (高号≥23# +${g.highRunes}) · 暗金 +${g.uniques} · 绿装 +${g.sets || 0} · 宝珠 +${g.jewels || 0}</div>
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

    if (!isAutoBackgroundCatchup) {
      if (typeof this.renderOfflineModalContent === 'function') this.renderOfflineModalContent();
    } else {
      pushLog(`⚡ 离线挂机追帧结算：已核销 ${cappedSec} 秒真实离线时长并发放收益！`, 'text-sky-300 font-bold');
      if (typeof this.renderOfflineModalContent === 'function') this.renderOfflineModalContent();
    }
    renderAll();
    return { dryRun: isDryRun, claimed: !isDryRun, claimedSec: isDryRun ? 0 : cappedSec, simulatedSec: cappedSec, slotCards, realmGains };
  },

};
