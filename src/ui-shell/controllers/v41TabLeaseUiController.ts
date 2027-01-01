/** PerpetualDusk V4.1 · Single-Active-Tab Lease UI, Handoff & Lifecycle Controller */
import {
  bindShellLeaseHooksV4, ChronicleRuntime, clearLastHostFlushErrorV4, clearV41SettlementFailureV4,
  Game, getLastHostFlushErrorV4, getRegisteredV41SessionForHostV4, getV41SettlementFailureV4,
  runPreDrainFlushHooksV43, Stage7Runtime, Stage8Runtime, waitForPendingHostFlushesV4, waitForV41SettlementDrainV4,
} from '../../core-sim';
import { hasPendingWaveDeathEventsV46 } from '../../core-sim/v4/hostSession/enemyThreatLiveRuntimeV46';
import { hasLiveRealmV42, realmRuntimeBusyV42 } from '../../core-sim/v4/hostSession/realmLiveRuntimeV42';
import { RealSoundFx } from '../../render-stage/audio/soundFx';
import { RealStageBridge } from '../../render-stage/stageBridge';
import { beginSessionWriteV42 } from '../../storage-adapter/v41/sessionWriteOperationV42';
import {
  TabLeaseCoordinatorV41,
  TabLeaseWriteGateV41,
  type TabLeaseBootResultV41,
  type TabLeaseBroadcastChannelLikeV41,
  type TabLeaseHandoffOutcomeV41,
  type TabLeaseHandoffSummaryV41,
  type TabLeaseLockManagerLikeV41,
  type TabLeaseOwnerScopeV41,
  type TabLeaseRejectReasonV41,
  type TabLeaseUiSnapshotV41,
} from '../../storage-adapter';
import {
  buildCurrentTabLeaseHandoffSummary,
  isV41SanctuaryMutationInFlight,
} from './v41SanctuaryController';

const RESUME_INTENT_SESSION_KEY = 'pd_v41_tab_lease_resume_intent';

let _activeCoordinator: TabLeaseCoordinatorV41 | null = null;
let _activeWriteGate: TabLeaseWriteGateV41 | null = null;
export function beginActiveSessionWriteV42() { return _activeWriteGate ? beginSessionWriteV42(_activeWriteGate) : undefined; }
let _clocksPermitted = false;
let _overlayBlocking = false;
let _preHandoffPaused = false;
let _preHandoffAudioEnabled = false;
let _bfcacheFrozen = false;
let _deathSettlementInFlight = false;
let _lifecycleListenersBound = false;
let _restartLoopTimerHook: (() => void) | null = null;
let _overlayEl: HTMLElement | null = null;

export function setTabLeaseRestartClockHook(fn: (() => void) | null): void {
  _restartLoopTimerHook = fn;
}

export function setDeathSettlementInFlightForLease(inFlight: boolean): void {
  _deathSettlementInFlight = Boolean(inFlight);
}

export function isTabLeaseActiveForClocks(): boolean {
  if (!_activeCoordinator) return true;
  if (_bfcacheFrozen || !_clocksPermitted) return false;
  return _activeCoordinator.hasVerifiedActiveLease();
}

export function isTabLeaseOverlayBlocking(): boolean {
  return _overlayBlocking;
}

export function getActiveTabLeaseCoordinator(): TabLeaseCoordinatorV41 | null {
  return _activeCoordinator;
}

export function stopAllGameClocksForLease(): void {
  _clocksPermitted = false;
  if (Game.timerId) {
    clearInterval(Game.timerId);
    Game.timerId = null;
  }
  if (typeof Stage8Runtime !== 'undefined' && typeof Stage8Runtime.stopAntiThrottleClock === 'function') {
    Stage8Runtime.stopAntiThrottleClock();
  }
  if (typeof RealStageBridge !== 'undefined' && typeof RealStageBridge.stopLoopForTabLease === 'function') {
    RealStageBridge.stopLoopForTabLease();
  }
  if (typeof RealSoundFx !== 'undefined' && typeof RealSoundFx.suspendForTabLease === 'function') {
    RealSoundFx.suspendForTabLease();
  }
  (globalThis as any).__pdStopCampfireLoopV48?.();
}

function resumeClocksAfterLocalRecovery(): void {
  _clocksPermitted = true;
  _bfcacheFrozen = false;
  Game.paused = _preHandoffPaused;
  if (typeof RealStageBridge !== 'undefined') {
    RealStageBridge.pausedByTabLease = false;
    RealStageBridge.startLoopOnce?.();
  }
  if (typeof RealSoundFx !== 'undefined') {
    RealSoundFx.suspendedByTabLease = false;
    RealSoundFx.enabled = _preHandoffAudioEnabled;
    if (_preHandoffAudioEnabled && RealSoundFx.ctx && RealSoundFx.ctx.state === 'suspended') {
      RealSoundFx.ctx.resume?.().catch?.(() => {});
    }
  }
  if (_restartLoopTimerHook) _restartLoopTimerHook();
  (globalThis as any).__pdResumeCampfireLoopV48?.();
}

export function evaluateTakeoverPrecheckV41(): {
  readonly ok: boolean;
  readonly reason?: TabLeaseRejectReasonV41;
  readonly message?: string;
} {
  if (isV41SanctuaryMutationInFlight() || _deathSettlementInFlight) {
    return {
      ok: false,
      reason: 'UNINTERRUPTIBLE_STAGE',
      message: '原窗口正在执行角色切换、导入或死亡结算等不可中断操作，请稍后再试。',
    };
  }
  const adapter = ChronicleRuntime.getStorageAdapter?.();
  if (!adapter || adapter.kind === 'memory' || adapter.isPersistentBackend === false) {
    return {
      ok: false,
      reason: 'STORAGE_UNRELIABLE',
      message: '当前存储后端不可跨窗口持久化，无法安全移交。',
    };
  }
  if (!ChronicleRuntime.hasActiveCharacter?.()) {
    return { ok: true };
  }
  const sl = ChronicleRuntime.getActiveSlot?.();
  if (sl && !sl.isStandbyPreview && sl.realm === 'hardcore') {
    if (sl.isFallenHardcore) {
      return { ok: true };
    }
    const curr = ChronicleRuntime.getCurrentDagNode?.();
    const hasPendingRealmLock = Boolean(ChronicleRuntime.getActiveRealmObj?.()?.activeEncounterTxV42);
    const inCamp = !hasLiveRealmV42() && !realmRuntimeBusyV42() && !hasPendingRealmLock && !Stage7Runtime?.activeSpecialEncounter
      && sl.battleTrackMode !== 'waypoint' && !curr?.isDirectWaypoint
      && Boolean(curr && (curr.depth === 0 || curr.type === 'camp' || curr.rawType === 'camp' || sl.currentNodeId === 'd0_camp'));
    const enemies = Array.isArray(Game.combat?.enemies) ? Game.combat.enemies : [];
    const liveEnemies = enemies.filter((e: any) => e && Number(e.hp || 0) > 0).length;
    const heroHp = Number(Game.combat?.hero?.hp ?? 0);
    if (!inCamp || liveEnemies > 0 || hasPendingWaveDeathEventsV46(Game.combat) || heroHp <= 0) {
      return {
        ok: false,
        reason: 'EXPERT_COMBAT_UNSAFE',
        message: '专家模式角色正处于战斗或非安全营地状态，为防误判满血或角色死亡，已拒绝跨窗口接管。请先回营地后再切换。',
      };
    }
  }
  return { ok: true };
}

export async function runSafeHandoffDrainAndSaveV41(
  owner: TabLeaseOwnerScopeV41,
  opts?: { readonly verifyPersistedReadback?: boolean },
): Promise<TabLeaseHandoffOutcomeV41> {
  // Step 2 (synchronous BEFORE first await): freeze inputs, stop clocks & audio, snapshot pre-handoff pause state.
  _preHandoffPaused = Boolean(Game.paused);
  _preHandoffAudioEnabled = Boolean(RealSoundFx?.enabled);
  Game.paused = true;
  stopAllGameClocksForLease();

  // Step 3: Drain all accepted logical operations, V41 commits, host saves, and active storage transactions.
  const drainAll = async () => {
    for (let pass = 0; pass < 8; pass++) {
      await waitForV41SettlementDrainV4();
      const v41 = getRegisteredV41SessionForHostV4();
      if (v41) await v41.waitForPendingWrites();
      await waitForPendingHostFlushesV4();
      await owner.waitForAllOperationsAndTransactions();
      if (!owner.hasPendingOperations()) break;
    }
  };
  await drainAll();

  const v41Session = getRegisteredV41SessionForHostV4();
  const existingErr =
    getV41SettlementFailureV4() ||
    v41Session?.getLastCommitError?.() ||
    getLastHostFlushErrorV4() ||
    owner.getLastOperationError();
  if (existingErr) {
    return {
      ok: false,
      reason: 'SAVE_FAILED',
      message: `在途操作或存档写入失败（${existingErr}），原窗口已保留锁与现场。`,
    };
  }

  // Step 4: Final save inside designated final-save token (never empty-bumping V41 rev or consuming RNG).
  return owner.runWithinFinalSave(async () => {
    const adapter = ChronicleRuntime.getStorageAdapter?.();
    if (!adapter || adapter.kind === 'memory' || adapter.isPersistentBackend === false) {
      return {
        ok: false,
        reason: 'STORAGE_UNRELIABLE',
        message: '持久化后端不可用（仅内存回退），拒绝宣布交接成功。',
      };
    }
    const hostSaved = await ChronicleRuntime.flushToIdb(true, { isFinalSave: true, writeContext: { scope: owner, isFinalSave: true } });
    if (!hostSaved) {
      return {
        ok: false,
        reason: 'SAVE_FAILED',
        message: `最终保存失败（${getLastHostFlushErrorV4() ?? 'RETURNED_FALSE'}），已保留本窗口锁与现场。`,
      };
    }

    await drainAll();
    const tailErr =
      getV41SettlementFailureV4() ||
      v41Session?.getLastCommitError?.() ||
      getLastHostFlushErrorV4() ||
      owner.getLastOperationError();
    if (tailErr) {
      return {
        ok: false,
        reason: 'SAVE_FAILED',
        message: `最终保存阶段出现未解决错误（${tailErr}），已保留本窗口锁与现场。`,
      };
    }

    // Optional readback verification of V41 persisted slot against in-memory session.
    const summary = buildCurrentTabLeaseHandoffSummary();
    if (opts?.verifyPersistedReadback !== false && summary.hasActiveCharacter && v41Session && summary.v41Rev >= 1) {
      const g = globalThis as Record<string, any>;
      const v41Storage = g.PerpetualDuskV41?.storageAdapter;
      if (v41Storage && typeof v41Storage.loadSlot === 'function') {
        try {
          const check = await v41Storage.loadSlot({
            accountId: summary.accountId,
            domain: summary.domain,
            slotId: summary.v41SlotId,
          });
          if (check.status !== 'OK' || !check.envelope || check.envelope.rev < summary.v41Rev) {
            return {
              ok: false,
              reason: 'SAVE_FAILED',
              message: 'V4.1 持久化回读校验未匹配当前已提交版本，已保留本窗口锁与现场。',
            };
          }
        } catch (err) {
          return {
            ok: false,
            reason: 'SAVE_FAILED',
            message: `V4.1 回读验证失败（${err instanceof Error ? err.message : String(err)}）`,
          };
        }
      }
    }

    return { ok: true, summary };
  });
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureOverlayElement(): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (_overlayEl && document.getElementById('v41TabLeaseOverlay')) return _overlayEl;
  const existing = document.getElementById('v41TabLeaseOverlay');
  if (existing) {
    _overlayEl = existing;
    return _overlayEl;
  }
  const el = document.createElement('div');
  el.setAttribute('id', 'v41TabLeaseOverlay');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('class', 'hidden fixed inset-0 z-[999] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4');
  document.body.appendChild(el);
  _overlayEl = el;
  return el;
}

function renderTabLeaseOverlay(snap: TabLeaseUiSnapshotV41): void {
  const showOverlay = snap.phase !== 'ACTIVE' || snap.subState === 'save_error';
  _overlayBlocking = showOverlay;
  if (!showOverlay) {
    if (_overlayEl) {
      _overlayEl.classList.add('hidden');
      _overlayEl.innerHTML = '';
    }
    return;
  }
  const el = ensureOverlayElement();
  if (!el) return;

  let title = '庇护所单窗口保护';
  let body = snap.statusMessage || '另一窗口正在征战。为保护进度，同一时间只能在一个窗口游戏。';
  let actionsHtml = '';

  if (snap.subState === 'acquiring' || snap.subState === 'idle') {
    title = '正在检测本地存档锁……';
    body = '正在确认是否已有其他游戏窗口在运行。';
  } else if (snap.subState === 'standby') {
    title = '另一窗口正在征战';
    if (snap.canRequestTakeover) {
      actionsHtml = `
        <button type="button" id="btnTabLeaseTakeover" class="px-4 py-2 rounded-lg font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 transition">在此窗口继续游戏</button>
        <button type="button" id="btnTabLeaseRetry" class="px-3 py-2 rounded-lg font-semibold bg-stone-900 hover:bg-stone-800 border border-stone-600 text-stone-200 transition">重试检测</button>
      `;
    } else {
      actionsHtml = `
        <button type="button" id="btnTabLeaseRetry" class="px-4 py-2 rounded-lg font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 transition">重试检测</button>
      `;
    }
  } else if (snap.subState === 'waiting_handoff' || snap.subState === 'waiting_slow') {
    title = snap.subState === 'waiting_slow' ? '原窗口响应较慢' : '正在接管存档进度';
    actionsHtml = `
      <button type="button" id="btnTabLeaseTakeover" disabled class="px-4 py-2 rounded-lg font-bold bg-stone-800 border border-stone-700 text-stone-400 cursor-not-allowed opacity-70">正在等待原窗口保存进度……</button>
      ${snap.subState === 'waiting_slow' ? '<button type="button" id="btnTabLeaseRetry" class="px-3 py-2 rounded-lg font-semibold bg-amber-900/80 hover:bg-amber-800 border border-amber-500/70 text-amber-100 transition">重试检测</button>' : ''}
      <button type="button" id="btnTabLeaseCancelWait" class="px-3 py-2 rounded-lg font-semibold bg-stone-900 hover:bg-stone-800 border border-stone-600 text-stone-200 transition">取消等待</button>
    `;
  } else if (snap.subState === 'save_error') {
    title = '保存未完成（已保留本窗口锁与现场）';
    body = snap.errorMessage || snap.statusMessage;
    actionsHtml = `
      <button type="button" id="btnTabLeaseRetrySave" class="px-4 py-2 rounded-lg font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 transition">重试保存</button>
      <button type="button" id="btnTabLeaseResumeLocal" class="px-3 py-2 rounded-lg font-semibold bg-stone-900 hover:bg-stone-800 border border-stone-600 text-stone-200 transition">返回本窗口处理</button>
    `;
  } else if (snap.subState === 'suspended') {
    title = '此窗口已暂停';
    body = '此窗口已暂停，可以关闭。如需在此窗口重新游玩，将完整重载并从本地存档恢复。';
    actionsHtml = `
      <button type="button" id="btnTabLeaseSwitchBack" class="px-4 py-2 rounded-lg font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 transition">切回此窗口</button>
    `;
  } else if (snap.subState === 'boot_error') {
    title = '存档恢复异常（已暂停写入）';
    body = snap.errorMessage || snap.statusMessage;
    actionsHtml = `
      <button type="button" id="btnTabLeaseRetry" class="px-4 py-2 rounded-lg font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 transition">重新读取存档</button>
    `;
  } else if (snap.subState === 'unsupported') {
    title = '当前环境不支持独占存档锁';
    body = `${snap.errorMessage || snap.statusMessage} 请切换至支持 Web Locks 的标准浏览器窗口，或刷新后重试。`;
    actionsHtml = `
      <button type="button" id="btnTabLeaseRetry" class="px-4 py-2 rounded-lg font-bold bg-amber-800 hover:bg-amber-700 border border-amber-400 text-amber-50 transition">重试检测</button>
    `;
  }

  const errDetail =
    snap.errorMessage && snap.subState === 'standby'
      ? `<div class="p-2.5 rounded bg-rose-950/60 border border-rose-700/70 text-xs text-rose-200">${escapeHtml(snap.errorMessage)}</div>`
      : '';

  el.classList.remove('hidden');
  el.innerHTML = `
    <div class="max-w-md w-full rounded-xl border border-amber-700/60 bg-[#14110e] p-5 shadow-2xl space-y-4 text-stone-200">
      <div class="space-y-1.5">
        <div class="text-[11px] uppercase tracking-[0.2em] text-amber-400/90 font-semibold">PerpetualDusk · 单活存档保护</div>
        <h2 class="text-lg font-bold text-amber-100">${escapeHtml(title)}</h2>
        <p class="text-sm text-stone-300 leading-relaxed">${escapeHtml(body)}</p>
      </div>
      ${errDetail}
      <div class="flex flex-wrap items-center gap-2 pt-1">${actionsHtml}</div>
    </div>
  `;

  el.querySelector('#btnTabLeaseTakeover')?.addEventListener('click', () => {
    void _activeCoordinator?.requestTakeover();
  });
  el.querySelector('#btnTabLeaseRetry')?.addEventListener('click', () => {
    void _activeCoordinator?.retryManualAcquire();
  });
  el.querySelector('#btnTabLeaseCancelWait')?.addEventListener('click', () => {
    _activeCoordinator?.cancelWaitingTakeover();
  });
  el.querySelector('#btnTabLeaseResumeLocal')?.addEventListener('click', () => {
    if (_activeCoordinator?.recoverFromSaveErrorToActive()) {
      clearLastHostFlushErrorV4();
      clearV41SettlementFailureV4();
      getRegisteredV41SessionForHostV4()?.clearLastCommitError?.();
      resumeClocksAfterLocalRecovery();
    }
  });
  el.querySelector('#btnTabLeaseRetrySave')?.addEventListener('click', async () => {
    const owner = _activeCoordinator?.getOwnerScope();
    if (!owner) return;
    clearLastHostFlushErrorV4();
    clearV41SettlementFailureV4();
    getRegisteredV41SessionForHostV4()?.clearLastCommitError?.();
    const ok = await owner.runWithinFinalSave(() => ChronicleRuntime.flushToIdb(true, { isFinalSave: true, writeContext: { scope: owner, isFinalSave: true } }));
    if (ok && _activeCoordinator?.recoverFromSaveErrorToActive()) {
      resumeClocksAfterLocalRecovery();
    }
  });
  el.querySelector('#btnTabLeaseSwitchBack')?.addEventListener('click', () => {
    // §3.2: Never acquire lock before reload; store one-shot intent and cold-reload page cleanly.
    try {
      globalThis.sessionStorage?.setItem(RESUME_INTENT_SESSION_KEY, '1');
    } catch {
      // Optional UX hint only; never grants authority.
    }
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  });
}

function bindGlobalLifecycleAndGuardListeners(): void {
  if (_lifecycleListenersBound || typeof window === 'undefined') return;
  _lifecycleListenersBound = true;

  window.addEventListener(
    'keydown',
    (ev: KeyboardEvent) => {
      if (!_overlayBlocking) return;
      const overlay = _overlayEl;
      const target = ev.target as Node | null;
      if (overlay && target && overlay.contains(target) && (ev.key === 'Tab' || ev.key === 'Enter' || ev.key === ' ')) {
        return;
      }
      ev.preventDefault();
      ev.stopImmediatePropagation?.();
      ev.stopPropagation();
    },
    true,
  );

  window.addEventListener('pagehide', (ev: PageTransitionEvent) => {
    const coord = _activeCoordinator;
    if (!coord || !coord.hasVerifiedActiveLease()) return;
    if (ev.persisted) {
      // §6 BFCache: immediately freeze clocks/rendering/audio when entering BFCache.
      _bfcacheFrozen = true;
      _preHandoffPaused = Boolean(Game.paused);
      _preHandoffAudioEnabled = Boolean(RealSoundFx?.enabled);
      stopAllGameClocksForLease();
      return;
    }
    if (ChronicleRuntime.initialized) {
      void ChronicleRuntime.flushToIdb(true);
    }
  });

  window.addEventListener('pageshow', (ev: PageTransitionEvent) => {
    if (!ev.persisted) return;
    const coord = _activeCoordinator;
    if (coord && coord.hasVerifiedActiveLease()) {
      resumeClocksAfterLocalRecovery();
      return;
    }
    // Original lock callback or owner scope is no longer valid -> full cold reload to re-acquire cleanly.
    if (typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  });
}

export interface BootWithTabLeaseOptions {
  readonly writeGate?: TabLeaseWriteGateV41;
  readonly accountId?: string;
  readonly locks?: TabLeaseLockManagerLikeV41 | null;
  readonly createBroadcastChannel?: (name: string) => TabLeaseBroadcastChannelLikeV41 | null;
  readonly hasSharedPersistentStorage?: boolean;
  readonly nativeExclusiveVerified?: boolean;
  readonly initialRetryDelaysMs?: readonly number[];
  readonly handoffWaitWarningMs?: number;
  readonly onAcquireAndBootGame: (
    owner: TabLeaseOwnerScopeV41,
    handoffSummary: TabLeaseHandoffSummaryV41 | null,
  ) => Promise<TabLeaseBootResultV41>;
}

export async function bootPerpetualDuskWithTabLease(
  opts: BootWithTabLeaseOptions,
): Promise<TabLeaseUiSnapshotV41> {
  bindGlobalLifecycleAndGuardListeners();
  const gate = opts.writeGate ?? new TabLeaseWriteGateV41();
  _activeWriteGate = gate;

  const adapter = ChronicleRuntime.getStorageAdapter?.();
  const hasSharedPersistent =
    opts.hasSharedPersistentStorage !== undefined
      ? opts.hasSharedPersistentStorage
      : Boolean(adapter && adapter.kind !== 'memory' && adapter.isPersistentBackend !== false);

  bindShellLeaseHooksV4({
    beginOperation: (label) => gate.getActiveOwnerScope()?.registerOperation(label) ?? null,
    getActiveOwnerScope: () => gate.getActiveOwnerScope(),
    isActiveForNewWork: () => Boolean(gate.getActiveOwnerScope()?.isValid() && gate.getActiveOwnerScope()?.getPhase() === 'ACTIVE'),
    isFinalSaveActive: () => Boolean(gate.getActiveOwnerScope()?.canWrite({ isFinalSave: true })),
    runWithinInitialLoad: (fn) => {
      const s = gate.getActiveOwnerScope();
      return s ? s.runWithinInitialLoad(fn) : fn();
    },
    runWithinDrainTask: (taskId, fn) => {
      const s = gate.getActiveOwnerScope();
      return s ? s.runWithinDrainTask(taskId, fn) : fn();
    },
    captureWriteValidityCheck: () => {
      const captured = gate.getActiveOwnerScope();
      if (!captured || !captured.isValid()) return null;
      return () => captured === gate.getActiveOwnerScope() && captured.isValid();
    },
  });

  const isRealBrowser = typeof window !== 'undefined' && typeof document !== 'undefined' && hasSharedPersistent;
  const coordinator = new TabLeaseCoordinatorV41({
    accountId: opts.accountId ?? 'local_pioneer',
    writeGate: gate,
    hasSharedPersistentStorage: hasSharedPersistent,
    nativeExclusiveVerified: opts.nativeExclusiveVerified,
    locks: opts.locks,
    createBroadcastChannel: opts.createBroadcastChannel,
    initialRetryDelaysMs: opts.initialRetryDelaysMs ?? (isRealBrowser ? [180, 360] : []),
    handoffWaitWarningMs: opts.handoffWaitWarningMs ?? 5000,
    hooks: {
      onAcquireAndBoot: async (owner, handoffSummary) => {
        const res = await opts.onAcquireAndBootGame(owner, handoffSummary);
        if (res.ok) {
          _clocksPermitted = true;
          _bfcacheFrozen = false;
        }
        return res;
      },
      onPrecheckTakeover: () => evaluateTakeoverPrecheckV41(),
      onBeforeEnterSaving: () => runPreDrainFlushHooksV43(),
      onBeginSafeHandoff: (owner) => runSafeHandoffDrainAndSaveV41(owner),
      onAfterRevokeAndSuspend: () => {
        stopAllGameClocksForLease();
        Game.paused = true;
      },
      onCleanupFailedBoot: () => {
        stopAllGameClocksForLease();
        Game.paused = true;
      },
      onStateChange: (snap) => {
        renderTabLeaseOverlay(snap);
        // The lobby opens during LOADING, before its animation clock is permitted.
        if (snap.phase === 'ACTIVE') (globalThis as any).__pdResumeCampfireLoopV48?.();
      },
    },
  });

  _activeCoordinator = coordinator;
  const g = globalThis as Record<string, any>;
  if (g.PerpetualDuskV41) {
    g.PerpetualDuskV41.tabLeaseCoordinator = coordinator;
  }

  let consumedResumeIntent = false;
  try {
    if (globalThis.sessionStorage?.getItem(RESUME_INTENT_SESSION_KEY) === '1') {
      globalThis.sessionStorage.removeItem(RESUME_INTENT_SESSION_KEY);
      consumedResumeIntent = true;
    }
  } catch {
    // Ignore storage access errors in restricted modes.
  }

  const snap = await coordinator.startInitialAcquire();
  if (consumedResumeIntent && snap.phase === 'STANDBY' && snap.canRequestTakeover) {
    // Wait a microtask for PROBE -> OWNER reply if available; if discovered, trigger one takeover negotiation.
    setTimeout(() => {
      const cur = coordinator.getSnapshot();
      if (cur.phase === 'STANDBY' && cur.knownOwnerId && !cur.pendingRequestId) {
        void coordinator.requestTakeover();
      }
    }, 120);
  }
  return coordinator.getSnapshot();
}

export function resetTabLeaseUiControllerForTest(): void {
  _activeCoordinator?.destroy();
  _activeCoordinator = null;
  _activeWriteGate?.bindOwnerScope(null);
  _activeWriteGate = null;
  _clocksPermitted = false;
  _overlayBlocking = false;
  _bfcacheFrozen = false;
  _deathSettlementInFlight = false;
  bindShellLeaseHooksV4(null);
  if (_overlayEl) {
    _overlayEl.classList.add('hidden');
    _overlayEl.innerHTML = '';
  }
}
