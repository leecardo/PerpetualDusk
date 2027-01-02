/**
 * PerpetualDusk V4.9.0 (M01–M02) · Power-Save Stage Freeze Overlay & ~1 Hz Passive UI Coalescing Scheduler
 * Keeps Layer 2 (`core-sim`) 100% Zero-DOM and wall-clock-free by coalescing passive UI updates in Layer 4
 * while flushing critical events and active player interactions immediately.
 */

import {
  AutoCruiseCore,
  BAG_CAPACITY_V41,
  ChronicleRuntime,
  getHeroAggregatedStats,
  isEquipmentStorageFullV41,
} from '../../core-sim';
import {
  extractAuthoritativeShieldSnapshotsV492,
  formatStaticShieldStatusLabelV492,
} from '../../core-sim/v4/runtime/shieldVisualFactsV492';
import { hasLiveRealmV42 } from '../../core-sim/v4/hostSession/realmLiveRuntimeV42';
import {
  getLastHostFlushErrorV4,
  getV41SettlementFailureV4,
} from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { nowMonotonicMs } from '../../core-sim/ports';
import { Game } from '../../core-sim/state';
import { RealStageBridge as StageBridge } from '../../render-stage/stageBridge';
import { getActiveV41LiveSession } from './v41SanctuaryDomRender';
import { isTabLeaseActiveForClocks } from './v41TabLeaseUiController';

export const POWER_SAVE_PASSIVE_INTERVAL_MS_V49 = 1000;

export type PassiveUiChannelV49 = 'hud' | 'battleDynamic' | 'combatLogs' | 'expeditionSlots' | 'all';

export interface PowerSaveSchedulerTargetsV49 {
  readonly renderHud: () => void;
  readonly renderBattleDynamic: (passive?: boolean) => void;
  readonly renderCombatLogs: (passive?: boolean) => void;
  readonly renderExpeditionAndSlotsUI: () => void;
  readonly renderAllPassive: () => void;
}

let _targets: PowerSaveSchedulerTargetsV49 | null = null;
let _timerId: ReturnType<typeof setTimeout> | null = null;
let _lastPassiveFlushMs = 0;

const _dirty = {
  hud: false,
  battleDynamic: false,
  combatLogs: false,
  expeditionSlots: false,
  all: false,
};

const _telemetry = {
  passiveFlushCount: 0,
  criticalFlushCount: 0,
  activeFlushCount: 0,
  coalescedPassiveCalls: 0,
};

interface CriticalSnapshotV49 {
  readonly heroDead: boolean;
  readonly mercDead: boolean;
  readonly dangerCount: number;
  readonly hasBoss: boolean;
  readonly paused: boolean;
  readonly pauseMsg: string;
  readonly bagFull: boolean;
  readonly stashFull: boolean;
  readonly saveErr: string;
  readonly leaseLost: boolean;
}

let _prevCritSnap: CriticalSnapshotV49 | null = null;

export function bindPowerSaveSchedulerTargetsV49(targets: PowerSaveSchedulerTargetsV49): void {
  _targets = targets;
}

export function getPowerSaveSchedulerTelemetryV49() {
  return {
    ..._telemetry,
    hasPendingTimer: _timerId !== null,
    lastPassiveFlushMs: _lastPassiveFlushMs,
  };
}

export function resetPowerSaveSchedulerTelemetryV49(): void {
  _telemetry.passiveFlushCount = 0;
  _telemetry.criticalFlushCount = 0;
  _telemetry.activeFlushCount = 0;
  _telemetry.coalescedPassiveCalls = 0;
}

function clearDirtyFlags(): void {
  _dirty.hud = false;
  _dirty.battleDynamic = false;
  _dirty.combatLogs = false;
  _dirty.expeditionSlots = false;
  _dirty.all = false;
}

export function cancelPendingPassivePowerSaveFlushV49(): void {
  if (_timerId !== null) {
    clearTimeout(_timerId);
    _timerId = null;
  }
  clearDirtyFlags();
}

function computeCriticalStateSignature(): { readonly urgentTransition: boolean } {
  const c: any = Game.combat;
  const v41 = getActiveV41LiveSession()?.getSession?.() ?? null;
  const cur: CriticalSnapshotV49 = {
    heroDead: Boolean(c?.hero && c.hero.hp <= 0),
    mercDead: Boolean(c?.merc && c.merc.hp <= 0),
    dangerCount: c?.enemyStatusV42?.pendingDeathEventsV46?.length ?? 0,
    hasBoss: Boolean(c?.enemies?.some((e: any) => e?.hp > 0 && (e.isBoss || e.isUber))),
    paused: Boolean(Game.paused),
    pauseMsg: String(AutoCruiseCore?.pauseBannerMsg || ''),
    bagFull: Boolean(v41 && v41.inventory.length >= BAG_CAPACITY_V41),
    stashFull: Boolean(v41 && isEquipmentStorageFullV41(v41)),
    saveErr: `${getLastHostFlushErrorV4() || ''}|${getV41SettlementFailureV4() || ''}`,
    leaseLost: !isTabLeaseActiveForClocks(),
  };
  const prev = _prevCritSnap;
  _prevCritSnap = cur;
  if (!prev) return { urgentTransition: false };
  const urgent =
    (!prev.heroDead && cur.heroDead) ||
    (!prev.mercDead && cur.mercDead) ||
    cur.dangerCount > prev.dangerCount ||
    (!prev.hasBoss && cur.hasBoss) ||
    (!prev.paused && cur.paused) ||
    (Boolean(cur.pauseMsg) && cur.pauseMsg !== prev.pauseMsg) ||
    (!prev.bagFull && cur.bagFull) ||
    (!prev.stashFull && cur.stashFull) ||
    (cur.saveErr !== '|' && cur.saveErr !== prev.saveErr) ||
    (!prev.leaseLost && cur.leaseLost);
  return { urgentTransition: urgent };
}

function flushDirtyNow(kind: 'passive' | 'critical'): void {
  if (_timerId !== null) {
    clearTimeout(_timerId);
    _timerId = null;
  }
  const t = _targets;
  if (!t) {
    clearDirtyFlags();
    return;
  }
  const runAll = _dirty.all;
  const runHud = _dirty.hud;
  const runBattle = _dirty.battleDynamic;
  const runLogs = _dirty.combatLogs;
  const runExp = _dirty.expeditionSlots;
  clearDirtyFlags();

  if (kind === 'critical') _telemetry.criticalFlushCount += 1;
  else {
    _telemetry.passiveFlushCount += 1;
    _lastPassiveFlushMs = nowMonotonicMs();
  }

  if (runAll) {
    t.renderAllPassive();
  } else {
    if (runHud) t.renderHud();
    if (runExp && Game.activeTab === 'battle') t.renderExpeditionAndSlotsUI();
    if (runBattle) t.renderBattleDynamic(true);
    if (runLogs && Game.activeTab === 'battle') t.renderCombatLogs(true);
  }
  syncStagePowerSaveFreezeOverlayV49();
}

export function isCriticalCombatLogV49(msg: string, cls: string): boolean {
  if (cls.includes('red') || cls.includes('q-unique') || cls.includes('q-set') || cls.includes('q-rune') || cls.includes('amber-200') || cls.includes('amber-300')) {
    return /破免|已满|阵亡|陨落|危险|结算未完成|失败|等级提升|圣物|暗金|套装|符文|路线|选择/.test(msg);
  }
  return /破免|已满|阵亡|陨落|结算未完成|保存失败/.test(msg);
}

export function requestPassiveUiChannelV49(channel: PassiveUiChannelV49, isCriticalHint = false): void {
  const t = _targets;
  if (!StageBridge.powerSaveMode || !t) {
    if (!t) return;
    if (channel === 'all') t.renderAllPassive();
    else if (channel === 'hud') t.renderHud();
    else if (channel === 'battleDynamic') t.renderBattleDynamic(true);
    else if (channel === 'combatLogs') { if (Game.activeTab === 'battle') t.renderCombatLogs(true); }
    else if (channel === 'expeditionSlots') t.renderExpeditionAndSlotsUI();
    return;
  }

  _dirty[channel] = true;
  const crit = computeCriticalStateSignature();
  if (isCriticalHint || crit.urgentTransition) {
    _dirty.hud = true;
    _dirty.battleDynamic = true;
    if (Game.activeTab === 'battle') {
      _dirty.combatLogs = true;
      _dirty.expeditionSlots = true;
    }
    flushDirtyNow('critical');
    return;
  }

  _telemetry.coalescedPassiveCalls += 1;
  if (_timerId !== null) return;
  const now = nowMonotonicMs();
  const dueMs = _lastPassiveFlushMs <= 0
    ? 0
    : Math.max(0, _lastPassiveFlushMs + POWER_SAVE_PASSIVE_INTERVAL_MS_V49 - now);
  _timerId = setTimeout(() => {
    _timerId = null;
    if (!StageBridge.powerSaveMode) {
      clearDirtyFlags();
      return;
    }
    flushDirtyNow('passive');
  }, dueMs);
}

export function notifyCriticalUiEventV49(): void {
  if (!StageBridge.powerSaveMode || !_targets) return;
  _dirty.hud = true;
  _dirty.battleDynamic = true;
  if (Game.activeTab === 'battle') {
    _dirty.combatLogs = true;
    _dirty.expeditionSlots = true;
  }
  flushDirtyNow('critical');
}

export function markActiveUiInteractionV49(): void {
  if (_timerId !== null) {
    clearTimeout(_timerId);
    _timerId = null;
  }
  clearDirtyFlags();
  _telemetry.activeFlushCount += 1;
  computeCriticalStateSignature();
  syncStagePowerSaveFreezeOverlayV49();
}

function isAtSafeCampWithoutCombat(): boolean {
  if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized || !ChronicleRuntime.hasActiveCharacter()) {
    return true;
  }
  if (hasLiveRealmV42()) return false;
  const sl = ChronicleRuntime.getActiveSlot?.();
  if (!sl || sl.isStandbyPreview) return true;
  if (sl.battleTrackMode === 'waypoint') return false;
  const curr = ChronicleRuntime.getCurrentDagNode?.();
  if (!curr) return true;
  return (curr.depth || 0) === 0 || curr.type === 'camp';
}

export function syncStagePowerSaveFreezeOverlayV49(): void {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const enabled = Boolean(StageBridge.powerSaveMode);
  document.documentElement?.setAttribute?.('data-power-save', enabled ? '1' : '0');

  const btn = document.getElementById('btnTogglePowerSave');
  if (btn && typeof btn.setAttribute === 'function') {
    btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    btn.setAttribute(
      'aria-label',
      enabled ? '省电挂机：已开启（战斗画面已冻结，点击恢复画面）' : '省电挂机：已关闭（点击开启，冻结战斗画面降低功耗）',
    );
    btn.title = enabled
      ? '省电挂机已开启：战斗画面已冻结（0 FPS），在线战斗与掉落照常推进；点击恢复画面'
      : '开启省电挂机：冻结战斗画面（0 FPS）并合并常规状态刷新，不改变战斗倍速与收益';
    const fullSpan = btn.querySelector?.<HTMLElement>('[data-power-save-full]');
    const compactSpan = btn.querySelector?.<HTMLElement>('[data-power-save-compact]');
    if (fullSpan && compactSpan) {
      fullSpan.textContent = enabled ? '省电挂机: 开' : '省电挂机: 关';
      compactSpan.textContent = enabled ? '省电:开' : '省电:关';
    } else {
      btn.textContent = enabled ? '省电挂机: 开' : '省电挂机: 关';
    }
    const nextCls = enabled
      ? 'ruin-btn-ember pd-tb-btn px-2 py-1 font-semibold text-amber-200'
      : 'ruin-btn pd-tb-btn px-2 py-1 font-medium text-sky-200';
    if (btn.className !== nextCls) btn.className = nextCls;
  }

  const overlay = document.getElementById('stagePowerSaveFreezeOverlay');
  if (!overlay || !overlay.classList?.toggle) return;
  const campModal = document.getElementById('campfireHallModal');
  const campHallOpen = Boolean(campModal && !campModal.classList?.contains?.('hidden'));
  const showOverlay =
    enabled &&
    StageBridge.tier !== 'text_gothic' &&
    Game.activeTab === 'battle' &&
    !campHallOpen &&
    !isAtSafeCampWithoutCombat();

  overlay.classList.toggle('hidden', !showOverlay);
  if (!showOverlay) return;

  const titleEl = document.getElementById('stagePowerSaveFreezeTitle');
  const subEl = document.getElementById('stagePowerSaveFreezeSub');
  const paused = Boolean(Game.paused);
  const titleTxt = paused ? '已暂停 · 画面已冻结' : '省电挂机中 · 画面已冻结';
  const subTxt = paused
    ? '战斗已暂停；点击「恢复画面」仅解除画面冻结，不会自动继续战斗'
    : '在线战斗与波次结算正常推进中，危险预警与重要掉落即时提示';
  if (titleEl && titleEl.textContent !== titleTxt) titleEl.textContent = titleTxt;
  if (subEl && subEl.textContent !== subTxt) subEl.textContent = subTxt;
  const shStatusEl = document.getElementById('stagePowerSaveShieldStatus');
  if (shStatusEl) {
    const shLbl = formatStaticShieldStatusLabelV492(extractAuthoritativeShieldSnapshotsV492({
      world: ChronicleRuntime?.v4Session?.getLiveWorld?.(),
      combat: Game.combat,
      heroStats: getHeroAggregatedStats(),
    }));
    shStatusEl.classList.toggle('hidden', !shLbl);
    if (shLbl && shStatusEl.textContent !== shLbl) shStatusEl.textContent = shLbl;
  }
}
