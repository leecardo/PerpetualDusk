/**
 * PerpetualDusk V4 · Pure Zero-DOM Lease Operation Registration, Serialized Host Flush & Settlement Drain
 * Accepts pure callback hooks only (zero browser/DOM globals).
 */

import type { IStorageAdapter } from '../../../storage-adapter/types.js';
import type { TabLeaseOwnerScopeV41, TabLeaseWriteContextV41 } from '../../../storage-adapter/v41/tabLeaseWriteGuardV41.js';
import { getUiHooks, pushLog, renderAll, showToast } from '../../ports.js';
import { crc32HexV4, tryRestoreRollingBuffersV4 } from './shellArchiveCodecV4.js';
import { nextLogicalClockMsV4 } from './shellDagAndSlotsV4.js';
import { computeNextHostSlotSeqV43 } from './slotIdentityRepairV43.js';
import { syncSlotCharBuildV2 } from './shellMasteryProjectionV4.js';
import { committedSlotV45 } from './onlineWaveProgressV45.js';

export interface ShellLeaseOpHandleV4 {
  readonly taskId: string;
  readonly scope?: TabLeaseOwnerScopeV41;
  isScopeValid(): boolean;
  complete(): void;
  fail(err: unknown): void;
}

export interface ShellLeaseHooksV4 {
  beginOperation?(label: string): ShellLeaseOpHandleV4 | null;
  getActiveOwnerScope?(): TabLeaseOwnerScopeV41 | null;
  isActiveForNewWork?(): boolean;
  isFinalSaveActive?(): boolean;
  runWithinInitialLoad?<T>(fn: () => Promise<T>): Promise<T>;
  runWithinDrainTask?<T>(taskId: string, fn: () => Promise<T>): Promise<T>;
  captureWriteValidityCheck?(): (() => boolean) | null;
}

export interface ChronicleInitResultV4 {
  readonly ok: boolean;
  readonly status: 'RESTORED' | 'CONFIRMED_EMPTY' | 'READ_ERROR' | 'CORRUPT' | 'INIT_SAVE_FAILED';
  readonly errorCode?: string;
  readonly crc32?: string;
}

let _leaseHooks: ShellLeaseHooksV4 | null = null;
let _lastObservedOwnerScope: TabLeaseOwnerScopeV41 | null = null;
let _hostFlushQueue: Promise<void> = Promise.resolve();
let _pendingHostFlushes = 0;
let _lastHostFlushError: string | null = null;

let _settlementQueue: Promise<void> = Promise.resolve();
let _pendingSettlements = 0;
let _lastSettlementError: string | null = null;
let _preDrainFlushHooks: Array<() => void> | undefined;
let _pendingPreDrainChecks: Array<() => boolean> | undefined;

export function registerPreDrainFlushHookV43(fn: () => void): void {
  _preDrainFlushHooks ??= [];
  if (!_preDrainFlushHooks.includes(fn)) _preDrainFlushHooks.push(fn);
}

export function registerPendingPreDrainCheckV43(fn: () => boolean): void {
  _pendingPreDrainChecks ??= [];
  if (!_pendingPreDrainChecks.includes(fn)) _pendingPreDrainChecks.push(fn);
}

export function hasPendingV41SettlementsV4(): boolean {
  if (_pendingSettlements > 0) return true;
  if (_pendingPreDrainChecks) {
    for (const check of _pendingPreDrainChecks) {
      if (check()) return true;
    }
  }
  return false;
}

export function runPreDrainFlushHooksV43(): void {
  if (!_preDrainFlushHooks) return;
  for (const fn of _preDrainFlushHooks) fn();
}

export function bindShellLeaseHooksV4(hooks: ShellLeaseHooksV4 | null): void {
  _leaseHooks = hooks;
  if (!hooks) _lastObservedOwnerScope = null;
}

export function getShellLeaseHooksV4(): ShellLeaseHooksV4 | null {
  return _leaseHooks;
}

export function getLastHostFlushErrorV4(): string | null {
  return _lastHostFlushError;
}

export function clearLastHostFlushErrorV4(): void {
  _lastHostFlushError = null;
}

export async function waitForPendingHostFlushesV4(): Promise<void> {
  runPreDrainFlushHooksV43();
  while (_pendingHostFlushes > 0) {
    await _hostFlushQueue;
  }
}

export function getV41SettlementFailureV4(): string | null {
  return _lastSettlementError;
}

export function clearV41SettlementFailureV4(): void {
  _lastSettlementError = null;
}

export async function waitForV41SettlementDrainV4(): Promise<void> {
  runPreDrainFlushHooksV43();
  while (_pendingSettlements > 0) {
    await _settlementQueue;
    runPreDrainFlushHooksV43();
  }
}

export function enqueueTrackedSettlementV4(
  label: string,
  work: (writeContext?: TabLeaseWriteContextV41) => Promise<void>,
  preOp?: ShellLeaseOpHandleV4 | null,
): Promise<boolean> {
  const hooks = _leaseHooks;
  const op = preOp !== undefined ? preOp : (hooks?.beginOperation ? hooks.beginOperation(label) : undefined);
  if (op === null) {
    return Promise.resolve(false);
  }
  if (op?.scope) _lastObservedOwnerScope = op.scope;
  const opScope = op?.scope ?? hooks?.getActiveOwnerScope?.() ?? undefined;
  const writeCtx: TabLeaseWriteContextV41 | undefined = op && opScope ? { scope: opScope, drainTaskId: op.taskId } : undefined;
  _pendingSettlements += 1;
  const runPromise = _settlementQueue.then(async () => {
    if (op && !op.isScopeValid()) {
      op.complete();
      return false;
    }
    try {
      const exec = () => work(writeCtx);
      if (op && hooks?.runWithinDrainTask) {
        await hooks.runWithinDrainTask(op.taskId, exec);
      } else {
        await exec();
      }
      op?.complete();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '存档写入失败');
      _lastSettlementError = msg;
      op?.fail(err);
      pushLog(`结算未完成：${msg}`, 'text-red-300');
      return false;
    }
  }).finally(() => {
    _pendingSettlements = Math.max(0, _pendingSettlements - 1);
  });
  _settlementQueue = runPromise.then(() => undefined, () => undefined);
  return runPromise;
}

export function runExclusiveHostSaveV42<T>(work: () => Promise<T>): Promise<T> {
  _pendingHostFlushes += 1;
  const result = _hostFlushQueue.then(work).finally(() => { _pendingHostFlushes -= 1; });
  _hostFlushQueue = result.then(() => undefined, () => undefined);
  return result;
}
export function runSerializedHostFlushV4(cr: any, silent = true, opts?: { readonly isFinalSave?: boolean; readonly writeContext?: TabLeaseWriteContextV41 }): Promise<boolean> {
  const hooks = _leaseHooks;
  const isFinal = Boolean(opts?.isFinalSave);
  const op = !isFinal && hooks?.beginOperation ? hooks.beginOperation('host_flush') : undefined;
  if (!isFinal && op === null) {
    return Promise.resolve(false);
  }
  if (op?.scope) _lastObservedOwnerScope = op.scope;
  const ownerScope = opts?.writeContext?.scope ?? op?.scope ?? hooks?.getActiveOwnerScope?.() ?? _lastObservedOwnerScope ?? undefined;
  const writeCtx: TabLeaseWriteContextV41 | undefined = opts?.writeContext
    ?? (isFinal && ownerScope ? { scope: ownerScope, isFinalSave: true } : (op && ownerScope ? { scope: ownerScope, drainTaskId: op.taskId } : undefined));
  return runExclusiveHostSaveV42(async () => {
    if (op && !op.isScopeValid()) {
      op.complete();
      return false;
    }
    const exec = async () => executeSingleHostFlushV4(cr, silent, writeCtx);
    try {
      const saved = op && hooks?.runWithinDrainTask
        ? await hooks.runWithinDrainTask(op.taskId, exec)
        : await exec();
      if (!saved) {
        _lastHostFlushError = 'HOST_ROLLING_SAVE_FAILED';
        op?.fail(new Error('HOST_ROLLING_SAVE_FAILED'));
      } else {
        _lastHostFlushError = null;
        op?.complete();
      }
      return saved;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'HOST_ROLLING_SAVE_EXCEPTION');
      _lastHostFlushError = msg;
      op?.fail(err);
      return false;
    }
  });
}

async function executeSingleHostFlushV4(cr: any, silent: boolean, writeCtx?: TabLeaseWriteContextV41): Promise<boolean> {
  if (cr.lastCrc32) {
    const saved = await tryRestoreRollingBuffersV4(cr.getStorageAdapter());
    if (!saved.restored || saved.bundle.checksumCrc32 !== cr.lastCrc32 || saved.bundle.bufferTag === cr.activeBufferTag) return false;
  }
  cr.captureLiveGameIntoActiveSlot();
  for (const s of cr.slots) syncSlotCharBuildV2(s);
  const payloadObj = { slots: cr.slots.map(committedSlotV45), realms: cr.realms, itemsLedger: cr.itemsLedger, activeSlotId: cr.activeSlotId };
  const checksumCrc32 = crc32HexV4(JSON.stringify(payloadObj));
  const tag: 'A' | 'B' = cr.activeBufferTag === 'B' ? 'B' : 'A';
  const bundle = {
    ...payloadObj,
    v44CleanRosterMigrated: true,
    bufferTag: tag,
    checksumCrc32,
    savedAt: nextLogicalClockMsV4(),
    unclaimedOfflineSeconds: Math.max(0, Math.floor(cr.unclaimedOfflineSeconds || 0)),
    offlineAck: cr.offlineAck,
    schemaVersion: 4,
  };
  const adapter = cr.getStorageAdapter();
  let saved = false;
  try {
    saved = Boolean(
      await adapter.saveRollingBuffer(tag, bundle, {
        slots: payloadObj.slots,
        realms: Object.values(cr.realms),
        items: Object.values(cr.itemsLedger),
      }, writeCtx),
    );
  } catch {
    saved = false;
  }
  if (!saved) return false;
  cr.lastCrc32 = checksumCrc32;
  cr.activeBufferTag = tag === 'A' ? 'B' : 'A';
  getUiHooks().updateIdbBadgeUI(`${adapter.displayLabel} [${tag}:${checksumCrc32}]`);
  if (!silent) showToast(`已原子落盘至 ${adapter.displayLabel} [CRC32 ${checksumCrc32}]`, 'gold');
  return true;
}

export async function runChronicleInitWithLeaseV4(
  cr: any,
  overrideAdapter?: IStorageAdapter,
  opts?: { readonly allowEmptyInitWrite?: boolean },
): Promise<ChronicleInitResultV4> {
  if (overrideAdapter) cr.setStorageAdapter(overrideAdapter);
  const adapter = cr.getStorageAdapter();
  let initOk = false;
  try {
    initOk = Boolean(await adapter.init());
  } catch (err) {
    cr.initialized = false;
    return { ok: false, status: 'READ_ERROR', errorCode: err instanceof Error ? err.message : 'ADAPTER_INIT_FAILED' };
  }
  cr.backendKind = initOk ? adapter.kind : 'memory';
  if (!initOk) {
    cr.initialized = false;
    return { ok: false, status: 'READ_ERROR', errorCode: 'HOST_ADAPTER_INIT_READ_ERROR' };
  }
  const restored = await tryRestoreRollingBuffersV4(adapter);
  if (restored.restored) {
    nextLogicalClockMsV4(restored.bundle.savedAt);
    cr.slots = restored.bundle.slots || [];
    cr._slotSeq = computeNextHostSlotSeqV43(cr.slots, cr._slotSeq || 0) - 1;
    for (const s of cr.slots) syncSlotCharBuildV2(s);
    cr.realms = restored.bundle.realms || {};
    cr.itemsLedger = restored.bundle.itemsLedger || {};
    cr.activeSlotId = restored.bundle.activeSlotId || (cr.slots[0]?.slotId ?? '');
    cr.lastCrc32 = restored.bundle.checksumCrc32;
    cr.activeBufferTag = restored.bundle.bufferTag === 'A' ? 'B' : 'A';
    cr.unclaimedOfflineSeconds = Math.max(0, Number((restored.bundle as any).unclaimedOfflineSeconds || 0));
    cr.offlineAck = (restored.bundle as any).offlineAck ?? {};
    cr.lastLiveHeartbeatAtMs = 0;
  } else if (restored.status === 'READ_ERROR' || restored.status === 'CORRUPT') {
    cr.initialized = false;
    return { ok: false, status: restored.status, errorCode: restored.errorCode };
  } else {
    cr.lastCrc32 = '';
    cr.offlineAck = {};
    cr.unclaimedOfflineSeconds = 0;
    cr.lastLiveHeartbeatAtMs = 0;
    cr.slots = [];
    cr.realms = {};
    cr.itemsLedger = {};
    cr.activeSlotId = '';
    if (opts?.allowEmptyInitWrite === false) {
      cr.initialized = false;
      return { ok: false, status: 'READ_ERROR', errorCode: 'UNEXPECTED_EMPTY_ON_HANDOFF_RESTORE' };
    }
    const hooks = _leaseHooks;
    const initSaveFn = () => runSerializedHostFlushV4(cr, true, { isFinalSave: true });
    const initSaved = hooks?.runWithinInitialLoad ? await hooks.runWithinInitialLoad(initSaveFn) : await initSaveFn();
    if (!initSaved) {
      cr.initialized = false;
      return { ok: false, status: 'INIT_SAVE_FAILED', errorCode: 'INITIAL_EMPTY_SAVE_FAILED' };
    }
  }
  cr.initialized = true;
  cr.loadSlotIntoLiveGame(cr.activeSlotId, true);
  getUiHooks().updateIdbBadgeUI(`${adapter.displayLabel} [${cr.lastCrc32}]`);
  renderAll();
  return {
    ok: true,
    status: restored.restored ? 'RESTORED' : 'CONFIRMED_EMPTY',
    crc32: cr.lastCrc32,
  };
}
