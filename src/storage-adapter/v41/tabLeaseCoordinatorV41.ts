/**
 * PerpetualDusk V4.1 · Single-Active-Tab Lease Coordinator (A-Lite)
 * Web Locks is the sole write-authority source; BroadcastChannel is strictly advisory negotiation.
 */

import {
  defaultTabLeaseIdGeneratorV41, detectBroadcastFactoryV41, detectBrowserLocksV41,
  formatTabLeaseConfigV41, isValidTabLeaseWireMessageV41, V41_TAB_LEASE_PROTOCOL_VERSION,
  type TabLeaseBootResultV41, type TabLeaseBroadcastChannelLikeV41, type TabLeaseCapabilityModeV41,
  type TabLeaseCoordinatorOptionsV41, type TabLeaseHandoffOutcomeV41, type TabLeaseHandoffSummaryV41,
  type TabLeaseLifecycleHooksV41, type TabLeaseLockManagerLikeV41, type TabLeaseRejectReasonV41,
  type TabLeaseUiSnapshotV41, type TabLeaseWireMessageV41,
} from './tabLeaseProtocolTypesV41.js';
import { TabLeaseOwnerScopeV41, type TabLeasePhaseV41, type TabLeaseWriteGateV41 } from './tabLeaseWriteGuardV41.js';

export * from './tabLeaseProtocolTypesV41.js';

type AcquireOutcome = 'acquired' | 'busy' | 'unsupported' | 'boot_error';

export class TabLeaseCoordinatorV41 {
  public readonly config: ReturnType<typeof formatTabLeaseConfigV41>;
  public readonly tabId: string;

  private readonly writeGate: TabLeaseWriteGateV41;
  private readonly hooks: TabLeaseLifecycleHooksV41;
  private readonly hasSharedPersistentStorage: boolean;
  private readonly nativeExclusiveVerified: boolean;
  private readonly locks: TabLeaseLockManagerLikeV41 | null;
  private readonly createChannelFn: ((name: string) => TabLeaseBroadcastChannelLikeV41 | null) | null;
  private readonly initialRetryDelaysMs: readonly number[];
  private readonly handoffWaitWarningMs: number;
  private readonly randomId: () => string;
  private readonly scheduleTimeout: (fn: () => void, ms: number) => unknown;
  private readonly clearScheduledTimeout: (handle: unknown) => void;

  private channel: TabLeaseBroadcastChannelLikeV41 | null = null;
  private capabilityMode: TabLeaseCapabilityModeV41 = 'blocked_no_lock';
  private phase: TabLeasePhaseV41 = 'STANDBY';
  private subState: TabLeaseUiSnapshotV41['subState'] = 'idle';
  private activeOwner: TabLeaseOwnerScopeV41 | null = null;
  private releaseActiveLock: (() => void) | null = null;
  private lockCallbackAlive = false;
  private pendingReleasePost: (() => void) | null = null;
  private acquireInFlight = false;
  private inFlightHandoffRequestId: string | null = null;
  private knownOwnerId: string | null = null;
  private activeProbeId: string | null = null;
  private activeRequestId: string | null = null;
  private activeTargetOwnerId: string | null = null;
  private waitWarnHandle: unknown = null;
  private statusMessage = '';
  private errorMessage: string | null = null;
  private lastRejectReason: TabLeaseRejectReasonV41 | null = null;
  private destroyed = false;

  public constructor(opts: TabLeaseCoordinatorOptionsV41) {
    this.config = formatTabLeaseConfigV41(opts.accountId);
    this.randomId = opts.randomId ?? defaultTabLeaseIdGeneratorV41;
    this.tabId = `tab_${this.randomId()}`;
    this.writeGate = opts.writeGate;
    this.hooks = opts.hooks;
    this.hasSharedPersistentStorage = opts.hasSharedPersistentStorage;
    this.nativeExclusiveVerified = Boolean(opts.nativeExclusiveVerified);
    this.locks = opts.locks !== undefined ? opts.locks : detectBrowserLocksV41();
    this.createChannelFn =
      opts.createBroadcastChannel !== undefined ? opts.createBroadcastChannel : detectBroadcastFactoryV41();
    this.initialRetryDelaysMs = opts.initialRetryDelaysMs ?? [];
    this.handoffWaitWarningMs = opts.handoffWaitWarningMs ?? 5000;
    this.scheduleTimeout = opts.scheduleTimeout ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearScheduledTimeout = opts.clearScheduledTimeout ?? ((h) => clearTimeout(h as any));
    this.initBroadcastChannel();
  }

  private initBroadcastChannel(): void {
    if (!this.hasSharedPersistentStorage || !this.createChannelFn) return;
    try {
      const ch = this.createChannelFn(this.config.channelName);
      if (ch) {
        this.channel = ch;
        ch.addEventListener('message', (ev) => this.handleWireMessage(ev.data));
      }
    } catch {
      this.channel = null;
    }
  }

  public getOwnerScope(): TabLeaseOwnerScopeV41 | null {
    return this.activeOwner;
  }

  public hasVerifiedActiveLease(): boolean {
    const o = this.activeOwner;
    if (!o || !o.isValid() || this.phase !== 'ACTIVE' || this.inFlightHandoffRequestId !== null) return false;
    return o.isEphemeralMemoryOnly || this.nativeExclusiveVerified || this.lockCallbackAlive;
  }

  public getSnapshot(): TabLeaseUiSnapshotV41 {
    return {
      tabId: this.tabId,
      ownerId: this.activeOwner?.ownerId ?? null,
      phase: this.phase,
      capabilityMode: this.capabilityMode,
      subState: this.subState,
      knownOwnerId: this.knownOwnerId,
      pendingRequestId: this.activeRequestId,
      canRequestTakeover: this.capabilityMode === 'full' && this.phase === 'STANDBY',
      statusMessage: this.statusMessage,
      errorMessage: this.errorMessage,
      lastRejectReason: this.lastRejectReason,
    };
  }

  private emitState(): void {
    this.hooks.onStateChange?.(this.getSnapshot());
  }

  private postWire(msg: TabLeaseWireMessageV41): void {
    try {
      this.channel?.postMessage(msg);
    } catch {
      // Broadcast is strictly advisory.
    }
  }

  public async startInitialAcquire(): Promise<TabLeaseUiSnapshotV41> {
    if (!this.hasSharedPersistentStorage) {
      await this.enterEphemeralMemoryMode();
      return this.getSnapshot();
    }
    const delays = [0, ...this.initialRetryDelaysMs];
    for (let i = 0; i < delays.length; i++) {
      if (delays[i] > 0) {
        await new Promise<void>((resolve) => { this.scheduleTimeout(resolve, delays[i]); });
      }
      if (this.destroyed) return this.getSnapshot();
      const attempt = await this.tryAcquireOnce(null);
      if (attempt !== 'busy') return this.getSnapshot();
    }
    if (this.capabilityMode === 'full') this.probeOwner();
    return this.getSnapshot();
  }

  private async bootWithOwner(
    owner: TabLeaseOwnerScopeV41,
    handoffSummary: TabLeaseHandoffSummaryV41 | null,
    activeMsg: string,
  ): Promise<boolean> {
    this.activeOwner = owner;
    this.writeGate.bindOwnerScope(owner);
    this.phase = 'LOADING';
    this.subState = 'acquiring';
    this.clearPendingTakeoverRequest();
    this.emitState();

    let bootRes: TabLeaseBootResultV41;
    try {
      bootRes = await this.hooks.onAcquireAndBoot(owner, handoffSummary);
    } catch (err) {
      bootRes = { ok: false, errorCode: 'BOOT_EXCEPTION', message: err instanceof Error ? err.message : String(err) };
    }
    if (!bootRes.ok) {
      await this.cleanupFailedBootOwner(owner, bootRes);
      return false;
    }
    owner.setPhase('ACTIVE');
    this.phase = 'ACTIVE';
    this.subState = 'active';
    this.statusMessage = activeMsg;
    this.errorMessage = null;
    this.emitState();
    return true;
  }

  private async enterEphemeralMemoryMode(): Promise<'acquired' | 'boot_error'> {
    this.capabilityMode = 'ephemeral_memory';
    const owner = new TabLeaseOwnerScopeV41({
      ownerId: `mem_${this.randomId()}`,
      tabId: this.tabId,
      isEphemeralMemoryOnly: true,
    });
    const ok = await this.bootWithOwner(owner, null, '临时内存会话（刷新或跨窗口不保留本地存档）');
    return ok ? 'acquired' : 'boot_error';
  }

  public async tryAcquireOnce(handoffSummary: TabLeaseHandoffSummaryV41 | null): Promise<AcquireOutcome> {
    if (this.destroyed || this.acquireInFlight) return 'busy';
    if (!this.hasSharedPersistentStorage) return this.enterEphemeralMemoryMode();
    if (!this.locks) {
      if (this.nativeExclusiveVerified) return this.acquireWithNativeExclusive(handoffSummary);
      return this.enterUnsupportedBlocked('当前环境不支持 Web Locks 独占锁，为避免共享存档并发损坏已阻止写入启动。');
    }
    return this.acquireWithWebLocks(handoffSummary);
  }

  private async acquireWithNativeExclusive(
    handoffSummary: TabLeaseHandoffSummaryV41 | null,
  ): Promise<'acquired' | 'boot_error'> {
    this.acquireInFlight = true;
    this.capabilityMode = this.channel ? 'full' : 'lock_only_no_broadcast';
    try {
      const owner = new TabLeaseOwnerScopeV41({ ownerId: `native_${this.randomId()}`, tabId: this.tabId });
      return (await this.bootWithOwner(owner, handoffSummary, '已获得原生独占存档锁')) ? 'acquired' : 'boot_error';
    } finally {
      this.acquireInFlight = false;
    }
  }

  private async acquireWithWebLocks(handoffSummary: TabLeaseHandoffSummaryV41 | null): Promise<AcquireOutcome> {
    this.acquireInFlight = true;
    this.subState = 'acquiring';
    this.emitState();
    let settledOutcome!: (val: AcquireOutcome) => void;
    const outcomeReady = new Promise<AcquireOutcome>((res) => { settledOutcome = res; });
    let outcomeSet = false;
    const resolveOutcome = (val: AcquireOutcome) => {
      if (outcomeSet) return;
      outcomeSet = true;
      settledOutcome(val);
    };

    const reqPromise = this.locks!.request(
      this.config.lockName,
      { mode: 'exclusive', ifAvailable: true },
      async (lock) => {
        this.capabilityMode = this.channel ? 'full' : 'lock_only_no_broadcast';
        if (!lock) {
          this.enterStandbyState();
          resolveOutcome('busy');
          return;
        }
        this.lockCallbackAlive = true;
        try {
          const owner = new TabLeaseOwnerScopeV41({ ownerId: `own_${this.randomId()}`, tabId: this.tabId });
          if (!(await this.bootWithOwner(owner, handoffSummary, '已获得独占存档锁'))) {
            resolveOutcome('boot_error');
            return;
          }
          resolveOutcome('acquired');
          await new Promise<void>((resolve) => { this.releaseActiveLock = resolve; });
        } finally {
          this.lockCallbackAlive = false;
        }
      },
    );

    reqPromise.then(
      () => {
        const afterRelease = this.pendingReleasePost;
        this.pendingReleasePost = null;
        afterRelease?.();
      },
      (err) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.enterUnsupportedBlocked(`排他锁不可用（${msg}），已阻止共享写入以保护存档。`);
        resolveOutcome('unsupported');
      },
    );

    try {
      return await outcomeReady;
    } finally {
      this.acquireInFlight = false;
    }
  }

  private async cleanupFailedBootOwner(owner: TabLeaseOwnerScopeV41, bootRes: TabLeaseBootResultV41): Promise<void> {
    try {
      await this.hooks.onCleanupFailedBoot?.(owner);
    } catch {
      // Always finish draining & revoking owner scope.
    }
    await owner.waitForAllOperationsAndTransactions();
    owner.revoke();
    this.writeGate.bindOwnerScope(null);
    if (this.activeOwner === owner) this.activeOwner = null;
    this.phase = 'STANDBY';
    this.subState = 'boot_error';
    this.statusMessage = bootRes.summaryMismatch
      ? '交接存档核对不符，已暂停启动以防覆盖进度。'
      : '读取或恢复本地存档失败，已暂停启动以保护原档。';
    this.errorMessage = bootRes.message ?? bootRes.errorCode ?? 'BOOT_FAILED';
    this.emitState();
  }

  private enterStandbyState(): void {
    this.phase = 'STANDBY';
    this.subState = 'standby';
    this.statusMessage =
      this.capabilityMode === 'lock_only_no_broadcast'
        ? '另一窗口正在征战。当前环境不支持跨窗口通信，请先在原窗口保存并关闭，再点击重试。'
        : '另一窗口正在征战。为保护进度，同一时间只能在一个窗口游戏。';
    this.errorMessage = null;
    this.emitState();
  }

  private enterUnsupportedBlocked(reasonText: string): 'unsupported' {
    this.capabilityMode = 'blocked_no_lock';
    this.phase = 'STANDBY';
    this.subState = 'unsupported';
    this.statusMessage = reasonText;
    this.errorMessage = reasonText;
    this.emitState();
    return 'unsupported';
  }

  public probeOwner(): string | null {
    if (!this.channel || this.phase !== 'STANDBY') return null;
    const reqId = `prb_${this.randomId()}`;
    this.activeProbeId = reqId;
    this.postWire({
      v: V41_TAB_LEASE_PROTOCOL_VERSION, channel: this.config.channelName,
      type: 'PROBE', requestId: reqId, requesterId: this.tabId,
    });
    return reqId;
  }

  public async retryManualAcquire(): Promise<AcquireOutcome> {
    this.clearPendingTakeoverRequest();
    this.errorMessage = null;
    this.lastRejectReason = null;
    const res = await this.tryAcquireOnce(null);
    if (res === 'busy' && this.capabilityMode === 'full') this.probeOwner();
    return res;
  }

  public async requestTakeover(): Promise<'acquired' | 'requested' | 'probed' | 'no_broadcast' | 'ignored'> {
    if (this.phase !== 'STANDBY' || this.activeRequestId) return 'ignored';
    const direct = await this.tryAcquireOnce(null);
    if (direct === 'acquired') return 'acquired';
    if (direct !== 'busy') return 'ignored';
    if (this.capabilityMode !== 'full' || !this.channel) {
      this.enterStandbyState();
      return 'no_broadcast';
    }
    if (!this.knownOwnerId) {
      this.probeOwner();
      this.statusMessage = '正在确认当前持锁窗口，确认后请再次点击“在此窗口继续游戏”。';
      this.emitState();
      return 'probed';
    }
    const reqId = `req_${this.randomId()}`;
    this.activeRequestId = reqId;
    this.activeTargetOwnerId = this.knownOwnerId;
    this.lastRejectReason = null;
    this.errorMessage = null;
    this.subState = 'waiting_handoff';
    this.statusMessage = '正在等待原窗口保存进度……';
    this.armWaitWarningTimer(reqId);
    this.emitState();
    this.postWire({
      v: V41_TAB_LEASE_PROTOCOL_VERSION, channel: this.config.channelName,
      type: 'REQUEST', requestId: reqId, requesterId: this.tabId, targetOwnerId: this.knownOwnerId,
    });
    return 'requested';
  }

  public cancelWaitingTakeover(): void {
    if (!this.activeRequestId) return;
    this.clearPendingTakeoverRequest();
    this.enterStandbyState();
  }

  private armWaitWarningTimer(requestId: string): void {
    if (this.waitWarnHandle !== null) {
      this.clearScheduledTimeout(this.waitWarnHandle);
      this.waitWarnHandle = null;
    }
    this.waitWarnHandle = this.scheduleTimeout(() => {
      if (this.activeRequestId !== requestId || this.phase !== 'STANDBY') return;
      this.subState = 'waiting_slow';
      this.statusMessage = '暂时无法连接原窗口，请返回原窗口检查保存状态，或关闭原窗口后重试。';
      this.emitState();
    }, this.handoffWaitWarningMs);
  }

  private clearPendingTakeoverRequest(): void {
    this.activeRequestId = null;
    this.activeTargetOwnerId = null;
    if (this.waitWarnHandle !== null) {
      this.clearScheduledTimeout(this.waitWarnHandle);
      this.waitWarnHandle = null;
    }
  }

  private handleWireMessage(raw: unknown): void {
    if (this.destroyed || !isValidTabLeaseWireMessageV41(raw, this.config.channelName)) return;
    if (raw.type === 'PROBE') this.onWireProbe(raw);
    else if (raw.type === 'OWNER') this.onWireOwner(raw);
    else if (raw.type === 'REQUEST') this.onWireRequest(raw);
    else if (raw.type === 'REJECTED') this.onWireRejected(raw);
    else if (raw.type === 'RELEASED') this.onWireReleased(raw);
  }

  private postOwnerReply(requestId: string, requesterId: string, ownerId: string): void {
    this.postWire({
      v: V41_TAB_LEASE_PROTOCOL_VERSION, channel: this.config.channelName,
      type: 'OWNER', requestId, requesterId, ownerId, tabId: this.tabId,
    });
  }

  private onWireProbe(msg: Extract<TabLeaseWireMessageV41, { type: 'PROBE' }>): void {
    const owner = this.activeOwner;
    if (!owner || !owner.isValid()) return;
    if (this.phase !== 'ACTIVE' && this.phase !== 'LOADING' && this.phase !== 'SAVING') return;
    this.postOwnerReply(msg.requestId, msg.requesterId, owner.ownerId);
  }

  private onWireOwner(msg: Extract<TabLeaseWireMessageV41, { type: 'OWNER' }>): void {
    if (msg.requesterId !== this.tabId || this.phase !== 'STANDBY') return;
    if (this.activeRequestId && this.activeTargetOwnerId && msg.ownerId !== this.activeTargetOwnerId) {
      // §4.1 #2: Original owner was replaced by a new owner -> refresh target & require explicit re-click.
      this.clearPendingTakeoverRequest();
      this.knownOwnerId = msg.ownerId;
      this.subState = 'standby';
      this.statusMessage = '原持锁窗口已变更，请再次点击“在此窗口继续游戏”以向新窗口发起请求。';
      this.errorMessage = null;
      this.emitState();
      return;
    }
    if (this.activeProbeId && msg.requestId !== this.activeProbeId) return;
    this.knownOwnerId = msg.ownerId;
    this.emitState();
  }

  private onWireRequest(msg: Extract<TabLeaseWireMessageV41, { type: 'REQUEST' }>): void {
    const owner = this.activeOwner;
    if (!owner || !owner.isValid()) return;
    if (msg.targetOwnerId !== owner.ownerId) {
      if (this.phase === 'ACTIVE' || this.phase === 'LOADING' || this.phase === 'SAVING') {
        this.postOwnerReply(msg.requestId, msg.requesterId, owner.ownerId);
      }
      return;
    }
    if (this.inFlightHandoffRequestId === msg.requestId) return;
    if (this.phase !== 'ACTIVE' || this.inFlightHandoffRequestId !== null) {
      this.sendRejected(msg.requestId, msg.requesterId, owner.ownerId, 'BUSY', '原窗口正在加载或移交中，请稍后重试。');
      return;
    }
    if (owner.isEphemeralMemoryOnly) {
      this.sendRejected(msg.requestId, msg.requesterId, owner.ownerId, 'STORAGE_UNRELIABLE', '当前为仅内存临时会话，不支持跨窗口交接。');
      return;
    }
    const pre = this.hooks.onPrecheckTakeover(owner);
    if (!pre.ok) {
      this.sendRejected(msg.requestId, msg.requesterId, owner.ownerId, pre.reason ?? 'BUSY', pre.message ?? '当前阶段不可移交');
      return;
    }
    try {
      this.hooks.onBeforeEnterSaving?.(owner);
    } catch {}
    this.inFlightHandoffRequestId = msg.requestId;
    owner.setPhase('SAVING');
    this.phase = 'SAVING';
    this.statusMessage = '正在安全保存并移交控制权……';
    this.emitState();
    void this.executeSafeHandoff(owner, msg.requestId, msg.requesterId);
  }

  private async finalizeRevokeAndSuspend(owner: TabLeaseOwnerScopeV41, afterLockReleased?: () => void): Promise<void> {
    await owner.waitForAllOperationsAndTransactions();
    owner.revoke();
    this.writeGate.bindOwnerScope(null);
    this.activeOwner = null;
    this.inFlightHandoffRequestId = null;
    this.phase = 'SUSPENDED';
    this.subState = 'suspended';
    this.statusMessage = '此窗口已暂停，可以关闭。';
    this.errorMessage = null;
    this.hooks.onAfterRevokeAndSuspend(owner);
    this.emitState();
    const releaseNow = this.releaseActiveLock;
    this.releaseActiveLock = null;
    if (releaseNow) {
      this.pendingReleasePost = afterLockReleased ?? null;
      releaseNow();
    } else {
      afterLockReleased?.();
    }
  }

  private async executeSafeHandoff(owner: TabLeaseOwnerScopeV41, requestId: string, requesterId: string): Promise<void> {
    let outcome: TabLeaseHandoffOutcomeV41;
    try {
      outcome = await this.hooks.onBeginSafeHandoff(owner);
    } catch (err) {
      outcome = { ok: false, reason: 'SAVE_FAILED', message: err instanceof Error ? err.message : String(err) };
    }
    if (!outcome.ok || !outcome.summary) {
      this.inFlightHandoffRequestId = null;
      this.subState = 'save_error';
      this.errorMessage = outcome.message ?? '最终保存失败，已保留原窗口现场与锁。';
      this.statusMessage = '移交保存失败：已保留本窗口锁与现场，请处理保存错误后再试。';
      this.sendRejected(
        requestId,
        requesterId,
        owner.ownerId,
        outcome.reason ?? 'SAVE_FAILED',
        outcome.message ?? '原窗口未完成保存，请先在原窗口处理。',
      );
      this.emitState();
      return;
    }
    const summary = outcome.summary;
    const releasedOwnerId = owner.ownerId;
    await this.finalizeRevokeAndSuspend(owner, () => {
      this.postWire({
        v: V41_TAB_LEASE_PROTOCOL_VERSION,
        channel: this.config.channelName,
        type: 'RELEASED',
        requestId,
        requesterId,
        ownerId: releasedOwnerId,
        summary,
      });
    });
  }

  public recoverFromSaveErrorToActive(): boolean {
    if (!this.activeOwner || !this.activeOwner.isValid() || this.phase !== 'SAVING' || this.subState !== 'save_error') {
      return false;
    }
    this.activeOwner.clearOperationError();
    this.activeOwner.setPhase('ACTIVE');
    this.phase = 'ACTIVE';
    this.subState = 'active';
    this.errorMessage = null;
    this.statusMessage = '已恢复本窗口运行';
    this.emitState();
    return true;
  }

  public async forceLocalReleaseForTestOrLifecycle(): Promise<boolean> {
    const owner = this.activeOwner;
    if (!owner || !owner.isValid()) return false;
    if (this.phase === 'ACTIVE') {
      this.hooks.onBeforeEnterSaving?.(owner);
      owner.setPhase('SAVING');
      this.phase = 'SAVING';
      const outcome = await this.hooks.onBeginSafeHandoff(owner);
      if (!outcome.ok) {
        this.subState = 'save_error';
        this.errorMessage = outcome.message ?? '保存失败，已保留锁';
        this.emitState();
        return false;
      }
    }
    await this.finalizeRevokeAndSuspend(owner);
    return true;
  }

  private sendRejected(
    requestId: string, requesterId: string, ownerId: string,
    reason: TabLeaseRejectReasonV41, message: string,
  ): void {
    this.postWire({
      v: V41_TAB_LEASE_PROTOCOL_VERSION, channel: this.config.channelName,
      type: 'REJECTED', requestId, requesterId, ownerId, reason, message,
    });
  }

  private onWireRejected(msg: Extract<TabLeaseWireMessageV41, { type: 'REJECTED' }>): void {
    if (msg.requesterId !== this.tabId || msg.requestId !== this.activeRequestId) return;
    if (this.activeTargetOwnerId && msg.ownerId !== this.activeTargetOwnerId) return;
    this.clearPendingTakeoverRequest();
    this.lastRejectReason = msg.reason;
    this.subState = 'standby';
    this.errorMessage = msg.reason === 'SAVE_FAILED' ? '原窗口未完成保存，请先在原窗口处理。' : msg.message;
    this.statusMessage = this.errorMessage;
    this.emitState();
  }

  private onWireReleased(msg: Extract<TabLeaseWireMessageV41, { type: 'RELEASED' }>): void {
    if (msg.requesterId !== this.tabId || msg.requestId !== this.activeRequestId) return;
    if (this.activeTargetOwnerId && msg.ownerId !== this.activeTargetOwnerId) return;
    this.clearPendingTakeoverRequest();
    this.knownOwnerId = null;
    void this.tryAcquireOnce(msg.summary).then((res) => {
      if (res === 'busy') {
        this.enterStandbyState();
        this.probeOwner();
      }
    });
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearPendingTakeoverRequest();
    try { this.channel?.close(); } catch { /* ignore */ }
    this.channel = null;
  }
}
