/**
 * PerpetualDusk V4.1 · Single-Active-Tab Write Authority Guard & Operation Drain Tracker
 * Enforces default-deny writes outside a valid locked OwnerScope and tracks in-flight ops & storage txs.
 */

import type {
  ChronicleEnvelopeDraftV41,
  IV41StorageAdapter,
  V41CasCommitOptions,
  V41CasCommitResult,
  V41LoadSlotResult,
  V41SlotCoordinate,
} from './typesV41.js';

export type TabLeasePhaseV41 = 'STANDBY' | 'LOADING' | 'ACTIVE' | 'SAVING' | 'SUSPENDED';

export interface TabLeaseWriteContextV41 {
  readonly scope: TabLeaseOwnerScopeV41;
  readonly allowInitialLoad?: boolean;
  readonly drainTaskId?: string;
  readonly isFinalSave?: boolean;
}

export interface TabLeaseOperationHandleV41 {
  readonly taskId: string;
  readonly label: string;
  readonly scope: TabLeaseOwnerScopeV41;
  isScopeValid(): boolean;
  complete(): void;
  fail(error: unknown): void;
}

export interface TabLeaseWriteCheckResultV41 {
  readonly ok: boolean;
  readonly errorCode?: string;
  readonly scope: TabLeaseOwnerScopeV41 | null;
}

export class TabLeaseOwnerScopeV41 {
  public readonly ownerId: string;
  public readonly tabId: string;
  public readonly isEphemeralMemoryOnly: boolean;

  private phase: TabLeasePhaseV41 = 'LOADING';
  private revoked = false;
  private opSeq = 0;
  private readonly activeOps = new Map<string, string>();
  private readonly opWaiters = new Set<() => void>();
  private activeTxCount = 0;
  private readonly txWaiters = new Set<() => void>();
  private initialLoadDepth = 0;
  private finalSaveDepth = 0;
  private readonly activeDrainContextIds = new Set<string>();
  private lastOpError: string | null = null;

  public constructor(params: {
    readonly ownerId: string;
    readonly tabId: string;
    readonly isEphemeralMemoryOnly?: boolean;
  }) {
    this.ownerId = params.ownerId;
    this.tabId = params.tabId;
    this.isEphemeralMemoryOnly = Boolean(params.isEphemeralMemoryOnly);
  }

  public getPhase(): TabLeasePhaseV41 {
    return this.phase;
  }

  public setPhase(next: TabLeasePhaseV41): void {
    if (this.revoked && next !== 'SUSPENDED') return;
    this.phase = next;
  }

  public isValid(): boolean {
    return !this.revoked;
  }

  public revoke(): void {
    this.revoked = true;
    this.phase = 'SUSPENDED';
    this.initialLoadDepth = 0;
    this.finalSaveDepth = 0;
    this.activeDrainContextIds.clear();
  }

  public canWrite(opts?: {
    readonly allowInitialLoad?: boolean;
    readonly drainTaskId?: string;
    readonly isFinalSave?: boolean;
  }): boolean {
    if (this.revoked) return false;
    if (this.phase === 'ACTIVE') return true;
    if (this.phase === 'LOADING') {
      return Boolean(opts?.allowInitialLoad || this.initialLoadDepth > 0);
    }
    if (this.phase === 'SAVING') {
      if (opts?.isFinalSave || this.finalSaveDepth > 0) return true;
      if (opts?.drainTaskId && this.activeOps.has(opts.drainTaskId)) return true;
      return this.activeDrainContextIds.size > 0;
    }
    return false;
  }

  /** CAS callers cannot borrow a concurrent task's ambient drain/final-save authority. */
  public canCommitCas(context?: TabLeaseWriteContextV41): boolean {
    if (this.phase !== 'SAVING') return this.canWrite(context);
    if (this.revoked || context?.scope !== this) return false;
    if (context.isFinalSave && this.finalSaveDepth > 0) return true;
    return Boolean(context.drainTaskId && this.activeOps.has(context.drainTaskId) &&
      this.activeDrainContextIds.has(context.drainTaskId));
  }

  public registerOperation(label: string): TabLeaseOperationHandleV41 | null {
    if (this.revoked || (this.phase !== 'ACTIVE' && this.phase !== 'LOADING')) {
      return null;
    }
    const taskId = `${this.ownerId}:op:${++this.opSeq}`;
    this.activeOps.set(taskId, label);
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      this.activeOps.delete(taskId);
      this.activeDrainContextIds.delete(taskId);
      if (this.activeOps.size === 0) {
        for (const wake of [...this.opWaiters]) wake();
        this.opWaiters.clear();
      }
    };
    return {
      taskId,
      label,
      scope: this,
      isScopeValid: () => !this.revoked,
      complete: finish,
      fail: (err: unknown) => {
        this.recordOperationError(err);
        finish();
      },
    };
  }

  public recordOperationError(err: unknown): void {
    this.lastOpError = err instanceof Error ? err.message : String(err || 'UNKNOWN_OPERATION_ERROR');
  }

  public getLastOperationError(): string | null {
    return this.lastOpError;
  }

  public clearOperationError(): void {
    this.lastOpError = null;
  }

  public hasPendingOperations(): boolean {
    return this.activeOps.size > 0 || this.activeTxCount > 0;
  }

  public async waitForAllOperationsAndTransactions(): Promise<void> {
    while (this.activeOps.size > 0 || this.activeTxCount > 0) {
      if (this.activeOps.size > 0) {
        await new Promise<void>((resolve) => this.opWaiters.add(resolve));
      }
      if (this.activeTxCount > 0) {
        await new Promise<void>((resolve) => this.txWaiters.add(resolve));
      }
    }
  }

  public async runWithinInitialLoad<T>(fn: () => Promise<T>): Promise<T> {
    this.initialLoadDepth += 1;
    try {
      return await fn();
    } finally {
      this.initialLoadDepth = Math.max(0, this.initialLoadDepth - 1);
    }
  }

  public async runWithinFinalSave<T>(fn: () => Promise<T>): Promise<T> {
    this.finalSaveDepth += 1;
    try {
      return await fn();
    } finally {
      this.finalSaveDepth = Math.max(0, this.finalSaveDepth - 1);
    }
  }

  public async runWithinDrainTask<T>(taskId: string, fn: () => Promise<T>): Promise<T> {
    if (!this.activeOps.has(taskId)) {
      throw new Error('LEASE_CONTENTION:UNREGISTERED_DRAIN_TASK');
    }
    this.activeDrainContextIds.add(taskId);
    try {
      return await fn();
    } finally {
      this.activeDrainContextIds.delete(taskId);
    }
  }

  public async trackStorageTransaction<T>(fn: () => Promise<T>): Promise<T> {
    this.activeTxCount += 1;
    try {
      return await fn();
    } finally {
      this.activeTxCount = Math.max(0, this.activeTxCount - 1);
      if (this.activeTxCount === 0) {
        for (const wake of [...this.txWaiters]) wake();
        this.txWaiters.clear();
      }
    }
  }
}

export class TabLeaseWriteGateV41 {
  private activeScope: TabLeaseOwnerScopeV41 | null = null;
  private readonly permissiveForTest: boolean;

  public constructor(opts?: { readonly permissiveForTest?: boolean }) {
    this.permissiveForTest = Boolean(opts?.permissiveForTest);
  }

  public isPermissiveTestMode(): boolean {
    return this.permissiveForTest;
  }

  public bindOwnerScope(scope: TabLeaseOwnerScopeV41 | null): void {
    this.activeScope = scope;
  }

  public getActiveOwnerScope(): TabLeaseOwnerScopeV41 | null {
    return this.activeScope;
  }

  public assertWriteAllowed(
    _opName: string,
    capturedCtx?: TabLeaseWriteContextV41 | null,
  ): TabLeaseWriteCheckResultV41 {
    if (this.permissiveForTest && !capturedCtx) {
      return { ok: true, scope: this.activeScope };
    }
    const scope = capturedCtx ? capturedCtx.scope : this.activeScope;
    if (!scope || scope !== this.activeScope || !scope.isValid()) {
      return { ok: false, errorCode: 'LEASE_OWNER_MISSING_OR_REVOKED', scope: null };
    }
    if (!scope.canWrite(capturedCtx ?? undefined)) {
      return { ok: false, errorCode: `LEASE_PHASE_DENIED_${scope.getPhase()}`, scope: null };
    }
    return { ok: true, scope };
  }

  public async trackWrite<T>(
    opName: string,
    fn: () => Promise<T>,
    capturedCtx?: TabLeaseWriteContextV41 | null,
  ): Promise<
    | { readonly allowed: true; readonly value: T; readonly errorCode?: never }
    | { readonly allowed: false; readonly errorCode: string; readonly value?: never }
  > {
    const chk = this.assertWriteAllowed(opName, capturedCtx);
    if (!chk.ok) {
      return { allowed: false, errorCode: chk.errorCode ?? 'LEASE_CONTENTION' };
    }
    if (!chk.scope) {
      return { allowed: true, value: await fn() };
    }
    const value = await chk.scope.trackStorageTransaction(fn);
    return { allowed: true, value };
  }
}

export function createPermissiveTestWriteGateV41(): TabLeaseWriteGateV41 {
  return new TabLeaseWriteGateV41({ permissiveForTest: true });
}

export function createGuardedV41StorageAdapter(
  inner: IV41StorageAdapter,
  gate: TabLeaseWriteGateV41,
): IV41StorageAdapter {
  return {
    get adapterKind() {
      return inner.adapterKind;
    },
    loadSlot: (coord: V41SlotCoordinate): Promise<V41LoadSlotResult> => inner.loadSlot(coord),
    readArchiveSnapshot: inner.readArchiveSnapshot?.bind(inner),
    readReceipt: inner.readReceipt?.bind(inner),
    applyIntent: inner.applyIntent && (async (intent, publish, valid) => {
      const owner = gate.getActiveOwnerScope();
      const res = await gate.trackWrite('v41.crossStore', () => inner.applyIntent!(intent, publish,
        () => owner === gate.getActiveOwnerScope() && gate.assertWriteAllowed('v41.crossStore').ok && valid()));
      if (!res.allowed) throw new Error(res.errorCode);
      return res.value;
    }),
    exportWholeSaveJson: (coord: V41SlotCoordinate) => inner.exportWholeSaveJson(coord),
    exportArchiveCode: (coord: V41SlotCoordinate) => inner.exportArchiveCode(coord),
    async commitSlotCas(
      coord: V41SlotCoordinate,
      nextDraft: ChronicleEnvelopeDraftV41,
      options: V41CasCommitOptions,
    ): Promise<V41CasCommitResult> {
      const scope = gate.getActiveOwnerScope();
      if (scope && !scope.canCommitCas(options.writeContext)) {
        return { status: 'LEASE_CONTENTION', errorCode: 'LEASE_EXPLICIT_CAS_CONTEXT_REQUIRED' };
      }
      const res = await gate.trackWrite('v41.commitSlotCas', () => inner.commitSlotCas(coord, nextDraft, options), options.writeContext);
      if (!res.allowed) {
        return { status: 'LEASE_CONTENTION', errorCode: res.errorCode };
      }
      return res.value;
    },
    async restoreVerifiedBackup(coord: V41SlotCoordinate): Promise<V41LoadSlotResult> {
      const res = await gate.trackWrite('v41.restoreVerifiedBackup', () => inner.restoreVerifiedBackup(coord));
      if (!res.allowed) {
        return {
          status: 'READONLY_RECOVERY',
          mode: 'readonly_recovery',
          envelope: null,
          recoverableBackupRev: null,
          errorCode: res.errorCode,
        };
      }
      return res.value;
    },
    async freezeExpertPermadeath(coord: V41SlotCoordinate, expectedRev: number): Promise<V41CasCommitResult> {
      const res = await gate.trackWrite('v41.freezeExpertPermadeath', () =>
        inner.freezeExpertPermadeath(coord, expectedRev),
      );
      if (!res.allowed) {
        return { status: 'LEASE_CONTENTION', errorCode: res.errorCode };
      }
      return res.value;
    },
    async importWholeSaveJson(coord: V41SlotCoordinate, rawJson: string): Promise<V41CasCommitResult> {
      const res = await gate.trackWrite('v41.importWholeSaveJson', () => inner.importWholeSaveJson(coord, rawJson));
      if (!res.allowed) {
        return { status: 'LEASE_CONTENTION', errorCode: res.errorCode };
      }
      return res.value;
    },
    async importArchiveCode(coord: V41SlotCoordinate, rawCode: string): Promise<V41CasCommitResult> {
      const res = await gate.trackWrite('v41.importArchiveCode', () => inner.importArchiveCode(coord, rawCode));
      if (!res.allowed) {
        return { status: 'LEASE_CONTENTION', errorCode: res.errorCode };
      }
      return res.value;
    },
    async deleteSlot(coord: V41SlotCoordinate): Promise<void> {
      const res = await gate.trackWrite('v41.deleteSlot', async () => {
        if (inner.deleteSlot) await inner.deleteSlot(coord);
      });
      if (!res.allowed) throw new Error(`LEASE_CONTENTION:${res.errorCode}`);
    },
    async wipeAllSlots(domain?: 'normal' | 'expert'): Promise<void> {
      const res = await gate.trackWrite('v41.wipeAllSlots', async () => {
        if (inner.wipeAllSlots) await inner.wipeAllSlots(domain);
      });
      if (!res.allowed) throw new Error(`LEASE_CONTENTION:${res.errorCode}`);
    },
  };
}
