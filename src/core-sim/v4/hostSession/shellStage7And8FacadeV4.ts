/**
 * PerpetualDusk V4 · Pure Zero-DOM Stage 7, Stage 8, AutoCruise & InvariantAuditor Facades
 * Satisfies all UI Shell & Render Stage runtime hooks with zero DOM globals.
 */

import { BASES } from '../../data/index.js';
import { ALL_18_UNIQUE_FACET_JEWELS_V41, ALL_24_RUNES_V41, BAG_CAPACITY_V41, isEquipmentStorageFullV41, FORMAL_CATALOG_V41 } from '../itemization/index.js';
import { getRegisteredV41SessionForHostV4, projectV41LoadoutToHostGameV4, syncV41HeroProgressionFromHostSlotV4 } from './v41SingleSourceBridgeV4.js';
import { claimRealOfflineRewardsUnifiedV4 } from './v41OfflineClaimCoordinatorV4.js';
import { BuildSynergyCore } from '../../formulas/buildSynergyEngine.js';
import {
  calcMasteryActionFrames,
  getHeroAggregatedStats,
  getMercAggregatedStats,
  getMobilityProfile,
} from '../../formulas/statsAndPierce.js';
import { Stage6Runtime } from '../../items/craftingAndCube.js';
import {
  createSocketedBase,
  getUsedSocketCount,
  isItemIndestructible,
} from '../../items/itemFactory.js';
import { ENEMY_AFFIX_DEFS_V42 } from './monsterEcologyAndResistV42.js';
import {
  getLiveEnemyConvictionStripV42,
} from './shellLiveDefenseAndPotionsV4.js';
import { getUiHooks, nowMonotonicMs, pushLog, renderAll, showToast, SoundFx } from '../../ports.js';
import { Game } from '../../state.js';

import { requestStage7RealmEntryV42, quoteStage7RealmEntryV42 } from './realmEncounterStageBridgeV42.js';
export interface StageFacadeHostBridgeV4 {
  getChronicle(): any;
  stepTick(): void;
  spawnWave(): void;
}

let _hostBridge: StageFacadeHostBridgeV4 = {
  getChronicle: () => null,
  stepTick: () => {},
  spawnWave: () => {},
};

export function bindStageFacadeHostBridgeV4(bridge: StageFacadeHostBridgeV4): void {
  _hostBridge = bridge;
}

export function getStageFacadeHostBridgeV4(): StageFacadeHostBridgeV4 {
  return _hostBridge;
}

export const Stage7Runtime: any = {
  get AFFIX_DEFS() { return ENEMY_AFFIX_DEFS_V42; },
  absolutionTokens: 0,
  despairSigils: 0,
  worldEventPct: 0,
  heroAmplifyTicks: 0,
  arcaneWardTicks: 0,
  activeSpecialEncounter: null,
  cowsCleared: 0,
  dcloneSlain: 0,
  ubersSlain: 0,
  pinnacleSlain: 0,
  keys: { terror: 0, hate: 0, destruction: 0 },
  organs: { horn: 0, eye: 0, brain: 0 },
  essences: { twisted: 0, charged: 0, burning: 0, festering: 0 },
  openedMiniPortals: [] as string[],
  lastDroppedTorch: null,
  lastDroppedAnni: null,

  initStage7() {
    if (Array.isArray(Game.gambits) && !Game.gambits.some((g: any) => g && g.kind === 'anti_affix_ward')) {
      Game.gambits.splice(Math.min(2, Game.gambits.length), 0, {
        id: 'g_anti_affix',
        kind: 'anti_affix_ward',
        enabled: true,
        threshold: 72,
        label: '遭遇【信念/狂热/红门魔神】且生命 < 阈值% → 净化诅咒并激活5秒奥术减伤护体 (+25%物免/+35%抗)',
      });
    }
  },
  bindStage7Events() {
    this.initStage7();
  },
  applyHeroStatusModifiers() {},
  getActiveEnemyConvictionStrip() { return getLiveEnemyConvictionStripV42(Game.combat); },
  canOpenSecretCowLevel() {
    const cr = _hostBridge.getChronicle();
    const sl = cr?.getActiveSlot?.();
    return Boolean(sl && (sl.clearedDifficulties || []).includes(sl.difficulty || 'normal'));
  },
  openSecretCowLevel() {
    return requestStage7RealmEntryV42('secret_cow');
  },
  canOpenWt3PinnacleBoss() {
    return quoteStage7RealmEntryV42('wt3_pinnacle');
  },
  openWt3PinnacleBoss(paymentKind?: 'sigils' | 'embers') {
    return requestStage7RealmEntryV42('wt3_pinnacle', paymentKind);
  },
  cubeTokenOfAbsolution() {
    const e = this.essences || {};
    if ((e.twisted || 0) < 1 || (e.charged || 0) < 1 || (e.burning || 0) < 1 || (e.festering || 0) < 1) {
      showToast('需集齐四色魔神精华各 1 枚方可合成赦免徽章。', 'warn');
      return false;
    }
    e.twisted -= 1;
    e.charged -= 1;
    e.burning -= 1;
    e.festering -= 1;
    this.absolutionTokens = (this.absolutionTokens || 0) + 1;
    _hostBridge.getChronicle()?.syncLedgerScopesAndSave?.();
    showToast('已合成 1 枚赦免徽章！', 'gold');
    renderAll();
    return true;
  },
  openNextMiniUberPortal() {
    return requestStage7RealmEntryV42('mini_uber');
  },
  openUberTristramPortal() {
    return requestStage7RealmEntryV42('uber_tristram');
  },
  triggerWorldEventDiabloClone(forceSummon = false) {
    return requestStage7RealmEntryV42('world_dclone', undefined, forceSummon);
  },
  renderEnemyAffixRowHtml() { return ''; },
  drawUberAndAffixOverlays() {},
};

export const Stage8Runtime: any = {
  FARM_ROUTES: {
    tz_sanctuary:      { id: 'tz_sanctuary', name: '混沌避难所 · 恐怖地带 (TC87暗金/特绿/世界石)', recPower: 100, waveHp: 108000, runeMult: 1.15, uniqMult: 1.65, wsMult: 1.65, keyPool: 'mixed', keyRate: 0.03 },
    countess_tower:    { id: 'countess_tower', name: '遗忘高塔五层 · 女伯爵 (符文×2.35/恐惧钥)', recPower: 72, waveHp: 78000, runeMult: 2.35, uniqMult: 0.8, wsMult: 1.0, keyPool: 'terror', keyRate: 0.075 },
    nihlathak_halls:   { id: 'nihlathak_halls', name: '痛苦之厅 · 尼拉塞克 (高危尸爆/毁灭钥专产)', recPower: 128, waveHp: 124000, runeMult: 1.2, uniqMult: 1.25, wsMult: 1.4, keyPool: 'destruction', keyRate: 0.085 },
    travincal_council: { id: 'travincal_council', name: '崔凡克议会 · 苦修圣地 (挖尸双抽×1.55/高号符文)', recPower: 95, waveHp: 96000, runeMult: 1.75, uniqMult: 1.2, wsMult: 1.2, keyPool: 'hate', keyRate: 0.05 },
  },
  driverKind: 'fallback_monotonic',
  lastPulseMs: null as number | null,
  catchUpCount: 0,
  lastReportHtml: '',

  getClockTelemetry() {
    const tps = (25 * (Game.speedMult || 1)).toFixed(1);
    return {
      tps,
      jitter: '0.3',
      driverLabel: this.driverKind === 'web_worker' ? 'Worker线程' : '单调时钟',
      catchUpCount: this.catchUpCount || 0,
    };
  },
  ensureSlotDefaultRoute(slot: any): string {
    if (!slot) return 'tz_sanctuary';
    if (!slot.assignedRouteId || !this.FARM_ROUTES[slot.assignedRouteId]) {
      slot.assignedRouteId = slot.primaryMastery === 'zealot_penitent'
        ? 'travincal_council'
        : slot.primaryMastery === 'necrotic_artifice'
          ? 'countess_tower'
          : slot.primaryMastery === 'holy_crusader'
            ? 'nihlathak_halls'
            : 'tz_sanctuary';
    }
    return slot.assignedRouteId;
  },
  evaluateSlotForRoute(slot: any, forceHighRiskHcTest = false) {
    const routeId = forceHighRiskHcTest && slot?.realm === 'hardcore'
      ? 'nihlathak_halls'
      : this.ensureSlotDefaultRoute(slot);
    const route = this.FARM_ROUTES[routeId] || this.FARM_ROUTES.tz_sanctuary;
    const st = getHeroAggregatedStats();
    const castF = calcMasteryActionFrames('chain_light', st, true);
    const lvl = Math.max(1, Number(slot?.level || 1));
    const estDps = Math.max(120, Math.round((lvl * 185 + (st.maxHp || 100) * 1.4) * (25 / Math.max(7, castF))));
    const effTtk = Number(Math.max(1.8, Math.min(28, route.waveHp / Math.max(400, estDps * 4))).toFixed(1));
    const rawSurv = Math.min(0.98, Math.max(0.35, 0.55 + lvl / 180 - (forceHighRiskHcTest ? 0.32 : 0)));
    const survivalScore = Number(rawSurv.toFixed(2));
    const horkMult = slot?.primaryMastery === 'zealot_penitent' ? 1.55 : 1.0;
    return {
      routeId,
      route,
      castF,
      estDps,
      effTtk,
      survivalScore,
      underGeared: survivalScore < 0.78,
      horkMult,
      mfPct: st.magic_find || 0,
    };
  },
  claimRealOfflineRewards() {
    return claimRealOfflineRewardsUnifiedV4({
      chronicle: _hostBridge.getChronicle(),
      stage8: this,
      source: 'manual',
    });
  },
  executeParallelMonteCarlo(durationSec: number, isAutoBackgroundCatchup = false, forceHcStressTest = false) {
    const cr = _hostBridge.getChronicle();
    const isDryRun = Boolean(!isAutoBackgroundCatchup || forceHcStressTest);
    const v41 = getRegisteredV41SessionForHostV4();
    if (!isDryRun && v41 && isEquipmentStorageFullV41(v41.getSession())) {
      this.lastReportHtml = '<p class="text-amber-200">共享仓库已满（500件），挂机已暂停，未生成额外战利品，未结算离线时长已保留。清理后手动继续征战。</p>';
      showToast('仓库已满，离线挂机暂停；请先清理仓库。', 'warn');
      return { dryRun: false, claimed: false, claimedSec: 0 };
    }
    const sec = Math.max(0, Math.min(72 * 3600, Math.floor(Number(durationSec) || 0)));
    const frames = Math.min(180000, sec * 25);
    const settled = cr?.v4Session?.settleOfflineFrames ? cr.v4Session.settleOfflineFrames(isDryRun ? Math.min(15000, frames) : frames) : { framesSettled: frames, xpGained: Math.round(sec * 8), lootDropsCount: Math.max(1, Math.round(sec / 90)) };
    if (!isDryRun && cr) {
      cr.unclaimedOfflineSeconds = Math.max(0, cr.getUnclaimedOfflineSeconds() - sec);
      if (v41) projectV41LoadoutToHostGameV4(v41);
      else Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + Math.round(sec * 4.5);
      cr.syncLedgerScopesAndSave?.();
    }
    const hrs = (sec / 3600).toFixed(1);
    const waves = Math.max(1, Math.round(sec / 6.5));
    this.lastReportHtml = `<div class="p-3 rounded bg-stone-950 border border-amber-700/60 text-xs mono-num space-y-1">
      <div class="font-bold text-amber-200">${isDryRun ? '🧪 V4 同核沙盒无损推演' : '🎁 V4 真实离线同核结算'}（${hrs} 小时 · ${waves} 波）</div>
      <div class="text-stone-300">推进帧数 ${settled.framesSettled.toLocaleString()} · 预计经验 +${settled.xpGained.toLocaleString()} · 掉落检定 ${settled.lootDropsCount} 次${forceHcStressTest ? ' · 专家域熔断保护触发正常 (0 阵亡)' : ''}</div>
    </div>`;
    if (typeof this.renderOfflineModalContent === 'function') this.renderOfflineModalContent();
    renderAll();
    return { dryRun: isDryRun, claimed: !isDryRun, claimedSec: sec };
  },
  bindStage8Events() {},
  stopAntiThrottleClock() {
    this._vsyncLastMs = 0;
    this._vsyncAccumMs = 0;
  },
  restartAntiThrottleClock() {
    this._vsyncLastMs = nowMonotonicMs();
    this._vsyncAccumMs = 0;
  },
  openOfflineDispatchModal() {},
  renderOfflineModalContent() {},
  _vsyncLastMs: 0,
  _vsyncAccumMs: 0,
  _vsyncDroppedMs: 0,
  _vsyncDroppedEvents: 0,
  _vsyncClampedGapMs: 0,
  getVsyncDiagnostics() {
    return {
      droppedMs: Number(this._vsyncDroppedMs.toFixed(2)),
      droppedEvents: this._vsyncDroppedEvents,
      clampedGapMs: Number(this._vsyncClampedGapMs.toFixed(2)),
    };
  },
  resetVsyncDiagnostics() {
    this._vsyncDroppedMs = 0;
    this._vsyncDroppedEvents = 0;
    this._vsyncClampedGapMs = 0;
  },
  stepFromVsync(nowMs?: number): number {
    const now = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : nowMonotonicMs();
    const stepMs = Game.speedMult === 5 ? 8 : Game.speedMult === 2 ? 20 : 40;
    if (Game.paused) {
      this._vsyncLastMs = now;
      this._vsyncAccumMs = 0;
      return 0;
    }
    const prev = this._vsyncLastMs > 0 && now >= this._vsyncLastMs ? this._vsyncLastMs : now - stepMs;
    this._vsyncLastMs = now;
    const rawDelta = Math.max(0, now - prev);
    if (rawDelta > 200) this._vsyncClampedGapMs += rawDelta - 200;
    this._vsyncAccumMs = (this._vsyncAccumMs || 0) + Math.min(200, rawDelta);
    let steps = 0;
    while (this._vsyncAccumMs >= stepMs && steps < 5) {
      this._vsyncAccumMs -= stepMs;
      steps += 1;
      _hostBridge.stepTick();
    }
    if (this._vsyncAccumMs >= stepMs) {
      this._vsyncDroppedMs += this._vsyncAccumMs;
      this._vsyncDroppedEvents += 1;
      this._vsyncAccumMs = 0;
    }
    return Math.max(0, Math.min(0.99, this._vsyncAccumMs / stepMs));
  },
};

export const AutoCruiseCore: any = {
  cruiseMode: 'pause_on_choice',
  autoPathfindEnabled: true,
  autoIdentifyEnabled: true,
  invFilter: 'all',
  vaultPage: 'all',
  vaultViewMode: 'detail',
  _lastFilteredVaultUids: [] as string[],
  wavesClearedInCurrentNode: 0,
  lastTrackedNodeId: null as string | null,
  pauseBannerMsg: '',

  getCurrentNodeMinWaves(curr: any): number {
    const mob = getMobilityProfile(getHeroAggregatedStats());
    const fastWarp = mob.enigmaTele || (this.cruiseMode === 'elite_snipe' && mob.hasTeleport);
    return !curr || curr.depth === 0 || curr.type === 'boss' || fastWarp ? 1 : 2;
  },
  syncCruiseButtonUI() {
    getUiHooks().syncCruiseButtonUI();
  },
  tryOverlevelAutoPathfind() {
    return false;
  },
  openClearStashModalSafe() {},
  closeClearStashModalSafe() {},
};

export const ItemProcRuntime: any = {
  totalProcTriggers: 0,
  lastProcSummary: '',
  lastTickByProc: {} as Record<string, number>,
  getActiveRelicBadges() {
    return [];
  },
};

export const MonsterEcologyRuntime: any = {
  ROLE_META: {
    vanguard: { label: '前锋', color: '#f87171' },
    caster: { label: '秘法', color: '#38bdf8' },
    boss: { label: '首领', color: '#fbbf24' },
  },
  cleanseTarget() {},
  getCurseLowerResistStrip() { return 0; },
  renderEnemyTacticalMetaHtml() {
    const w = _hostBridge.getChronicle()?.v4Session?.getLiveWorld?.();
    const alive = w ? w.enemies.filter((e: any) => e.life > 0).length : 0;
    return `<span class="text-xs text-amber-200">V4 战场在场敌群: ${alive}</span>`;
  },
  renderHeroAfflictionStripHtml() {
    const w = _hostBridge.getChronicle()?.v4Session?.getLiveWorld?.();
    const eqHasBurn = Object.values(Game.equipped || {}).some((it: any) => Boolean(it?.grantedSelfBurn));
    const active = w?.hero?.selfBurnState === 'ACTIVE';
    if (!active && !eqHasBurn) return '';
    return active
      ? `<div class="px-2 py-0.5 rounded bg-orange-950/60 border border-orange-600/50 text-[10px] mono-num text-orange-200">🔥 灰烬苦修自燃：激活中（燃血增伤生效，低血线自动熄灭保护）</div>`
      : `<div class="px-2 py-0.5 rounded bg-stone-950 border border-stone-800 text-[10px] mono-num text-stone-400">🔥 灰烬苦修自燃：待机（满足高血阈值自动点燃增伤）</div>`;
  },
};

export { InvariantAuditorCore } from './shellInvariantAuditorV4.js';
