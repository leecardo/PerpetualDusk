/**
 * PerpetualDusk V4.1 · Unified Offline Settlement & Safe Claim Orchestrator (Zero-DOM)
 * Enforces single-flight mutual exclusion, lease-valid batch commits before deduction,
 * proportional partial-failure recovery without replay, and stash-full preservation.
 */

import { renderAll, showToast } from '../../ports.js';
import { Game } from '../../state.js';
import type { V41LiveSession } from '../itemization/index.js';
import {
  clearV41SettlementFailureV4,
  enqueueTrackedSettlementV4,
  getShellLeaseHooksV4,
} from './shellLeaseRuntimeHooksV4.js';
import {
  getRegisteredV41SessionForHostV4,
  isEquipmentStorageFullV41,
  projectV41LoadoutToHostGameV4,
  readActiveLootFilterV41,
  resolveEffectiveZoneAndDropLevelsV4,
} from './v41SingleSourceBridgeV4.js';

export type OfflineSettlementStopReasonV41 =
  | 'completed'
  | 'stash_full'
  | 'lease_revoked'
  | 'storage_error'
  | 'no_session';

export interface OfflineSettlementReceiptV41 {
  readonly ok: boolean;
  readonly requestedSec: number;
  readonly settledSec: number;
  readonly settledBatches: number;
  readonly totalBatches: number;
  readonly stopReason: OfflineSettlementStopReasonV41;
  readonly errorCode?: string;
}

export interface UnifiedOfflineClaimResultV41 {
  readonly ok: boolean;
  readonly claimed: boolean;
  readonly skippedInFlight: boolean;
  readonly requestedSec: number;
  readonly settledSec: number;
  readonly remainingSec: number;
  readonly settledBatches: number;
  readonly totalBatches: number;
  readonly stopReason: OfflineSettlementStopReasonV41 | 'in_flight' | 'nothing_to_claim';
  readonly hostSaved: boolean;
  readonly errorCode?: string;
}

export interface UnifiedOfflineClaimOptionsV41 {
  readonly chronicle?: any;
  readonly stage8?: any;
  readonly source?: 'button' | 'visibility_resume' | 'manual';
}

interface OfflineClaimHostBridgeV4 {
  getChronicle(): any;
  getStage8(): any;
}

let _offlineHostBridge: OfflineClaimHostBridgeV4 = {
  getChronicle: () => null,
  getStage8: () => null,
};

let _offlineClaimInFlight: Promise<UnifiedOfflineClaimResultV41> | null = null;

export function bindOfflineClaimHostBridgeV4(bridge: OfflineClaimHostBridgeV4): void {
  _offlineHostBridge = bridge;
}

export function isOfflineClaimInFlightV4(): boolean {
  return _offlineClaimInFlight !== null;
}

function clampOfflineSecondsV41(rawSeconds: number): number {
  if (!Number.isFinite(rawSeconds)) return 0;
  return Math.max(0, Math.min(72 * 3600, Math.floor(rawSeconds)));
}

function computeOfflineBatchCountV41(requestedSec: number): number {
  return Math.max(1, Math.min(12, Math.round(requestedSec / 1200)));
}

function computeOfflineBatchSliceSecV41(totalSec: number, totalBatches: number, idx: number): number {
  const start = Math.floor((totalSec * idx) / totalBatches);
  const end = Math.floor((totalSec * (idx + 1)) / totalBatches);
  return Math.max(0, end - start);
}

function checkLeaseAuthorityBeforeWorkV41(): { readonly ok: boolean; readonly errorCode?: string } {
  const hooks = getShellLeaseHooksV4();
  if (!hooks) return { ok: true };
  if (hooks.isActiveForNewWork && !hooks.isActiveForNewWork()) {
    return { ok: false, errorCode: 'LEASE_NOT_ACTIVE' };
  }
  if (hooks.captureWriteValidityCheck) {
    const check = hooks.captureWriteValidityCheck();
    if (!check || !check()) {
      return { ok: false, errorCode: 'LEASE_OWNER_MISSING_OR_REVOKED' };
    }
  }
  return { ok: true };
}

function classifyBatchFailureReasonV41(
  status: string | undefined,
  errorCode: string | undefined,
): OfflineSettlementStopReasonV41 {
  if (errorCode === 'STASH_CAPACITY_FULL') return 'stash_full';
  if (status === 'LEASE_CONTENTION' || String(errorCode ?? '').includes('LEASE')) {
    return 'lease_revoked';
  }
  return 'storage_error';
}

interface OfflineBatchLoopResultV41 {
  readonly settledBatches: number;
  readonly settledSec: number;
  readonly stopReason: OfflineSettlementStopReasonV41;
  readonly errorCode?: string;
}

async function runOfflineBatchesLoopV41(
  v41: V41LiveSession,
  requestedSec: number,
  totalBatches: number,
  alvl: number,
): Promise<OfflineBatchLoopResultV41> {
  const hooks = getShellLeaseHooksV4();
  const isLeaseValid = hooks?.captureWriteValidityCheck ? hooks.captureWriteValidityCheck() : null;
  let settledBatches = 0;
  let settledSec = 0;
  let stopReason: OfflineSettlementStopReasonV41 = 'completed';
  let errorCode: string | undefined;

  for (let w = 0; w < totalBatches; w++) {
    if (v41 !== getRegisteredV41SessionForHostV4()) {
      stopReason = 'no_session';
      errorCode = 'V41_SESSION_DETACHED';
      break;
    }
    if (isLeaseValid && !isLeaseValid()) {
      stopReason = 'lease_revoked';
      errorCode = 'LEASE_REVOKED_MID_OFFLINE';
      break;
    }
    const cur = v41.getSession();
    if (isEquipmentStorageFullV41(cur)) {
      stopReason = 'stash_full';
      errorCode = 'STASH_CAPACITY_FULL';
      break;
    }
    const claimId = cur.claimWatermark + 1;
    const parityIdx = claimId - 1;
    const batchSec = computeOfflineBatchSliceSecV41(requestedSec, totalBatches, w);
    const isFinalBatch = w === totalBatches - 1;
    const result = await v41.commitIntent({
      kind: 'settle_wave_loot_v41',
      expectedRev: cur.rev,
      claimId,
      areaLevel: alvl,
      goldGain: Math.round((140 + alvl * 22) * Math.max(0.5, batchSec / 1200)),
      dustGain: 4,
      shardGain: 2,
      emberGain: isFinalBatch && alvl >= 45 ? 1 : 0,
      rollEquipmentDrop: parityIdx % 2 === 0,
      rollMaterialDrop: parityIdx % 4 === 0,
      isBossEncounter: isFinalBatch,
      lootFilter: readActiveLootFilterV41(),
    });
    if (!result.ok) {
      stopReason = classifyBatchFailureReasonV41(result.status, result.errorCode);
      errorCode = result.errorCode ?? result.status;
      break;
    }
    settledBatches += 1;
    settledSec += batchSec;
  }
  if (v41 === getRegisteredV41SessionForHostV4() && settledBatches > 0) {
    projectV41LoadoutToHostGameV4(v41);
    renderAll();
  }
  return { settledBatches, settledSec, stopReason, errorCode };
}

export async function settleOfflineSecondsIntoV41DetailedV4(
  elapsedSeconds: number,
  chronicle?: any,
): Promise<OfflineSettlementReceiptV41> {
  const requestedSec = clampOfflineSecondsV41(elapsedSeconds);
  const v41 = getRegisteredV41SessionForHostV4();
  if (!v41 || requestedSec < 5) {
    return { ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches: 0, stopReason: 'no_session' };
  }
  const totalBatches = computeOfflineBatchCountV41(requestedSec);
  const leaseCheck = checkLeaseAuthorityBeforeWorkV41();
  if (!leaseCheck.ok) {
    return {
      ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches,
      stopReason: 'lease_revoked', errorCode: leaseCheck.errorCode,
    };
  }
  const sl = chronicle?.getActiveSlot?.() ?? v41.getSession().build;
  const { dropLvl: alvl } = resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, chronicle?.getCurrentDagNode?.());

  let loopRes: OfflineBatchLoopResultV41 | null = null;
  await enqueueTrackedSettlementV4('settle_offline', async () => {
    loopRes = await runOfflineBatchesLoopV41(v41, requestedSec, totalBatches, alvl);
  });

  if (!loopRes) {
    return {
      ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches,
      stopReason: 'lease_revoked', errorCode: 'LEASE_OWNER_MISSING_OR_REVOKED',
    };
  }
  const settled: OfflineBatchLoopResultV41 = loopRes;
  const ok = settled.stopReason === 'completed' && settled.settledBatches === totalBatches;
  if (ok) clearV41SettlementFailureV4();
  return {
    ok,
    requestedSec,
    settledSec: settled.settledSec,
    settledBatches: settled.settledBatches,
    totalBatches,
    stopReason: settled.stopReason,
    errorCode: settled.errorCode,
  };
}

export function settleOfflineSecondsIntoV41V4(elapsedSeconds: number, chronicle?: any): Promise<boolean> {
  return settleOfflineSecondsIntoV41DetailedV4(elapsedSeconds, chronicle).then((r) => r.ok);
}

export function settleOfflineTwoHoursIntoV41V4(chronicle?: any): Promise<boolean> {
  return settleOfflineSecondsIntoV41V4(7200, chronicle);
}

function buildOfflineSettlementReportHtmlV41(
  receipt: OfflineSettlementReceiptV41,
  settledFrames: { readonly framesSettled: number; readonly xpGained: number; readonly lootDropsCount: number } | null,
  remainingSec: number,
): string {
  const hrs = (receipt.settledSec / 3600).toFixed(2);
  const waves = Math.max(1, Math.round(receipt.settledSec / 6.5));
  if (receipt.stopReason === 'completed' && settledFrames) {
    return `<div class="p-3 rounded bg-stone-950 border border-amber-700/60 text-xs mono-num space-y-1">
      <div class="font-bold text-amber-200">🎁 V4.1 真实离线同核结算（${hrs} 小时 · ${waves} 波 · ${receipt.settledBatches}/${receipt.totalBatches} 批）</div>
      <div class="text-stone-300">推进帧数 ${settledFrames.framesSettled.toLocaleString()} · 预计经验 +${settledFrames.xpGained.toLocaleString()} · 掉落检定 ${settledFrames.lootDropsCount} 次</div>
    </div>`;
  }
  if (receipt.stopReason === 'stash_full') {
    const partialNote = receipt.settledBatches > 0
      ? `已完成 ${receipt.settledBatches}/${receipt.totalBatches} 批（${receipt.settledSec}秒），剩余 ${remainingSec} 秒已保留；`
      : `待领取时长 ${remainingSec} 秒已保留；`;
    return `<p class="text-amber-200">共享仓库已满（500件），离线挂机暂停，未生成额外战利品。${partialNote}清理仓库后可继续领取。</p>`;
  }
  if (receipt.stopReason === 'lease_revoked') {
    return `<p class="text-amber-200">窗口存档写权已转移（${receipt.errorCode ?? 'LEASE_REVOKED'}），已核销 ${receipt.settledBatches}/${receipt.totalBatches} 批，剩余 ${remainingSec} 秒未丢弃。</p>`;
  }
  return `<p class="text-red-300">离线结算中断（${receipt.errorCode ?? receipt.stopReason}）：已完成 ${receipt.settledBatches}/${receipt.totalBatches} 批（${receipt.settledSec}秒），剩余 ${remainingSec} 秒已完整保留，重试将仅补齐剩余批次。</p>`;
}

function notifyOfflineStopToastV41(receipt: OfflineSettlementReceiptV41, remainingSec: number): void {
  if (receipt.stopReason === 'stash_full') {
    showToast(`仓库已满，离线结算暂停（剩余 ${remainingSec} 秒已保留）；请先清理仓库。`, 'warn');
  } else if (receipt.stopReason === 'lease_revoked') {
    showToast('当前窗口写权已转移，未结算离线时长已保留。', 'warn');
  } else if (receipt.stopReason === 'storage_error') {
    showToast(`离线结算中断（${receipt.errorCode ?? '存储异常'}），剩余 ${remainingSec} 秒已保留，可稍后重试。`, 'warn');
  } else if (receipt.stopReason === 'no_session') {
    showToast('V4.1 角色存档尚未就绪，离线时长已保留。', 'warn');
  }
}

async function applySettledReceiptToHostV41(
  cr: any,
  stage8: any,
  v41: V41LiveSession | null,
  receipt: OfflineSettlementReceiptV41,
): Promise<{ readonly remainingSec: number; readonly hostSaved: boolean }> {
  const beforeUnclaimed = cr?.getUnclaimedOfflineSeconds?.() ?? 0;
  let settledFrames: { readonly framesSettled: number; readonly xpGained: number; readonly lootDropsCount: number } | null = null;
  let hostSaved = false;

  if (receipt.settledSec > 0 && cr) {
    cr.unclaimedOfflineSeconds = Math.max(0, beforeUnclaimed - receipt.settledSec);
    const frames = Math.min(180000, receipt.settledSec * 25);
    settledFrames = cr.v4Session?.settleOfflineFrames
      ? cr.v4Session.settleOfflineFrames(frames)
      : { framesSettled: frames, xpGained: Math.round(receipt.settledSec * 8), lootDropsCount: Math.max(1, Math.round(receipt.settledSec / 90)) };
    if (v41 && v41 === getRegisteredV41SessionForHostV4()) {
      projectV41LoadoutToHostGameV4(v41);
    } else {
      Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + Math.round(receipt.settledSec * 4.5);
    }
    if (receipt.stopReason !== 'lease_revoked') {
      cr.captureLiveGameIntoActiveSlot?.();
      if (cr.hasActiveCharacter?.()) cr.v4Session?.refreshShellBuild?.(cr.getActiveSlot?.());
      hostSaved = Boolean(await cr.flushToIdb?.(true));
    }
  }

  const remainingSec = cr?.getUnclaimedOfflineSeconds?.() ?? Math.max(0, receipt.requestedSec - receipt.settledSec);
  if (stage8) {
    stage8.lastReportHtml = buildOfflineSettlementReportHtmlV41(receipt, settledFrames, remainingSec);
    if (typeof stage8.renderOfflineModalContent === 'function') stage8.renderOfflineModalContent();
  }
  if (!receipt.ok) notifyOfflineStopToastV41(receipt, remainingSec);
  renderAll();
  return { remainingSec, hostSaved };
}

async function runUnifiedOfflineClaimV41(opts?: UnifiedOfflineClaimOptionsV41): Promise<UnifiedOfflineClaimResultV41> {
  const cr = opts?.chronicle ?? _offlineHostBridge.getChronicle();
  const stage8 = opts?.stage8 ?? _offlineHostBridge.getStage8();
  const requestedSec = clampOfflineSecondsV41(cr?.getUnclaimedOfflineSeconds?.() ?? 0);
  if (requestedSec < 5) {
    if (opts?.source !== 'visibility_resume') showToast('当前暂无待领取的真实离线挂机时长。', 'info');
    return {
      ok: false, claimed: false, skippedInFlight: false, requestedSec, settledSec: 0,
      remainingSec: requestedSec, settledBatches: 0, totalBatches: 0, stopReason: 'nothing_to_claim', hostSaved: false,
    };
  }
  const leaseCheck = checkLeaseAuthorityBeforeWorkV41();
  if (!leaseCheck.ok) {
    const receipt: OfflineSettlementReceiptV41 = {
      ok: false, requestedSec, settledSec: 0, settledBatches: 0,
      totalBatches: computeOfflineBatchCountV41(requestedSec),
      stopReason: 'lease_revoked', errorCode: leaseCheck.errorCode,
    };
    const { remainingSec } = await applySettledReceiptToHostV41(cr, stage8, null, receipt);
    return {
      ok: false, claimed: false, skippedInFlight: false, requestedSec, settledSec: 0,
      remainingSec, settledBatches: 0, totalBatches: receipt.totalBatches,
      stopReason: 'lease_revoked', hostSaved: false, errorCode: leaseCheck.errorCode,
    };
  }
  const v41 = getRegisteredV41SessionForHostV4();
  const receipt = await settleOfflineSecondsIntoV41DetailedV4(requestedSec, cr);
  const { remainingSec, hostSaved } = await applySettledReceiptToHostV41(cr, stage8, v41, receipt);
  return {
    ok: receipt.ok && hostSaved,
    claimed: receipt.settledSec > 0,
    skippedInFlight: false,
    requestedSec: receipt.requestedSec,
    settledSec: receipt.settledSec,
    remainingSec,
    settledBatches: receipt.settledBatches,
    totalBatches: receipt.totalBatches,
    stopReason: receipt.stopReason,
    hostSaved,
    errorCode: receipt.errorCode,
  };
}

export function claimRealOfflineRewardsUnifiedV4(
  opts?: UnifiedOfflineClaimOptionsV41,
): Promise<UnifiedOfflineClaimResultV41> {
  if (_offlineClaimInFlight) {
    const cr = opts?.chronicle ?? _offlineHostBridge.getChronicle();
    const remainingSec = cr?.getUnclaimedOfflineSeconds?.() ?? 0;
    return Promise.resolve({
      ok: false,
      claimed: false,
      skippedInFlight: true,
      requestedSec: 0,
      settledSec: 0,
      remainingSec,
      settledBatches: 0,
      totalBatches: 0,
      stopReason: 'in_flight',
      hostSaved: false,
    });
  }
  const promise = runUnifiedOfflineClaimV41(opts).finally(() => {
    if (_offlineClaimInFlight === promise) {
      _offlineClaimInFlight = null;
    }
  });
  _offlineClaimInFlight = promise;
  return promise;
}
