/** PerpetualDusk V4.1 · Unified Offline Settlement & Claim Orchestrator */

import { Game } from '../../state.js';
import { supplyClearedWavesV4 } from './shellBeltPotionsV4.js';
import { creditWaveXpV4, waveXpV4 } from './waveProgressionV4.js';
import type { ChronicleSaveEnvelopeV41 } from '../contracts/itemizationV41.js';
type Plan = NonNullable<ChronicleSaveEnvelopeV41['offlinePlan']>;
import { renderAll, showToast } from '../../ports.js';
import type { V41LiveSession } from '../itemization/index.js';
import {
  clearV41SettlementFailureV4,
  enqueueTrackedSettlementV4,
  getShellLeaseHooksV4,
} from './shellLeaseRuntimeHooksV4.js';
import {
  syncV41HeroProgressionFromHostSlotV4,
  getAlignedV41SessionV4,
  isEquipmentStorageFullV41,
  projectV41LoadoutToHostGameV4,
  readActiveLootFilterV41,
  resolveEffectiveZoneAndDropLevelsV4,
  getRegisteredV41StorageAdapterForHostV4,
} from './v41SingleSourceBridgeV4.js';
import { resumeOfflineClaimV42 } from './offlineClaimV42.js';
import { captureOfflinePreClaimSnapshotV43, emitOfflineBattleReportLogV43 } from './offlineReportLogV43.js';
import { formatOfflineClaimOutcomeBannerV47 } from '../uiProjection/allPagesAndOfflineSummaryV47.js';
import { getWaypointByIdV42 } from './waypointAndRealmCatalogV42.js';

export function offlineSourceLabelV42({ waypointId, difficulty, tormentTier = 0 }: {
  waypointId?: string | null; difficulty: string; tormentTier?: number | null;
}) {
  const name = getWaypointByIdV42(waypointId ?? '')?.label ?? waypointId ?? '深渊远征';
  const wt = Math.max(0, Math.floor(tormentTier ?? 0));
  const tier = ['I', 'II', 'III'][wt - 1] ?? wt;
  const diff = difficulty === 'hell' ? (wt > 0 ? `地狱·折磨 ${tier}` : '地狱')
    : difficulty === 'nightmare' ? '噩梦' : difficulty === 'torment' ? '折磨' : '普通';
  return `${name} · ${diff}`;
}

export type OfflineSettlementStopReasonV41 =
  | 'completed'
  | 'stash_full'
  | 'lease_revoked'
  | 'storage_error'
  | 'qualification_required'
  | 'batch_limit'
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
  pace: Plan['pace'],
): Promise<OfflineBatchLoopResultV41> {
  const hooks = getShellLeaseHooksV4();
  const isLeaseValid = hooks?.captureWriteValidityCheck ? hooks.captureWriteValidityCheck() : null;
  let settledBatches = 0;
  let settledSec = 0;
  let stopReason: OfflineSettlementStopReasonV41 = 'completed';
  let errorCode: string | undefined;

  const state = v41.getSession();
  const prev = state.offlinePlan;
  let plan: Plan = prev && prev.done < prev.batches ? prev : {
    pace,
    firstClaimId: state.claimWatermark + 1, seconds: requestedSec, batches: totalBatches,
    areaLevel: alvl, done: 0, frames: Math.min(180000, requestedSec * 25),
  };
  alvl = plan.areaLevel;
  for (let w = plan.done; w < plan.batches; w++) {
    if (v41 !== getAlignedV41SessionV4()) {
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
    const batchSec = computeOfflineBatchSliceSecV41(plan.seconds, plan.batches, w);
    const isFinalBatch = w === plan.batches - 1;
    const result = await v41.commitIntent({
      kind: 'settle_wave_loot_v41',
      expectedRev: cur.rev,
      claimId,
      offlinePlan: { ...plan, done: w + 1 },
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
    const next = v41.getSession().offlinePlan!;
    settledSec += next.pace ? next.elapsed! - (plan.elapsed ?? 0) : batchSec;
    plan = next;
    if (next.done !== w + 1) {
      stopReason = 'stash_full';
      errorCode = 'STASH_CAPACITY_FULL';
      break;
    }
  }
  if (v41 === getAlignedV41SessionV4() && settledBatches > 0) {
    projectV41LoadoutToHostGameV4(v41);
    renderAll();
  }
  return { settledBatches, settledSec, stopReason, errorCode };
}

function pendingSnapshotV42(plan?: ReturnType<V41LiveSession['getSession']>['offlinePlan']): boolean {
  return Boolean(plan?.snapshotV42 && plan.done < plan.batches);
}

export async function settleOfflineSecondsIntoV41DetailedV4(
  elapsedSeconds: number,
  chronicle?: any,
  sealOnStashFull = false,
): Promise<OfflineSettlementReceiptV41> {
  const requestedSec = clampOfflineSecondsV41(elapsedSeconds);
  const v41 = getAlignedV41SessionV4();
  const plan = v41?.getSession().offlinePlan;
  if (!v41 || requestedSec < (pendingSnapshotV42(plan) ? 1 : 5)) {
    return { ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches: 0, stopReason: 'no_session' };
  }
  const adapter = getRegisteredV41StorageAdapterForHostV4();
  if (pendingSnapshotV42(plan)) {
    if (!adapter || !chronicle) {
      return { ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches: 0,
        stopReason: 'storage_error', errorCode: 'OFFLINE_CROSS_STORE_REQUIRED' };
    }
    let receipt: OfflineSettlementReceiptV41 | undefined;
    await enqueueTrackedSettlementV4('offline_v42', async (writeContext) => {
      const hooks = getShellLeaseHooksV4();
      const captured = hooks?.captureWriteValidityCheck ? hooks.captureWriteValidityCheck() : () => true;
      const valid = () => Boolean(captured?.()) && v41 === getAlignedV41SessionV4();
      receipt = await resumeOfflineClaimV42(chronicle, v41, adapter, valid, { adaptiveFullDrain: true, sealOnStashFull, writeContext });
    });
    return receipt ?? { ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches: 0,
      stopReason: 'lease_revoked', errorCode: 'LEASE_NOT_ACTIVE' };
  }
  if (chronicle?.getActiveSlot?.()?.battleTrackMode === 'waypoint') {
    return { ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches: 0,
      stopReason: 'qualification_required', errorCode: 'FROZEN_OFFLINE_PLAN_REQUIRED' };
  }
  const totalBatches = plan && plan.done < plan.batches ? plan.batches - plan.done : computeOfflineBatchCountV41(requestedSec);
  const leaseCheck = checkLeaseAuthorityBeforeWorkV41();
  if (!leaseCheck.ok) {
    return {
      ok: false, requestedSec, settledSec: 0, settledBatches: 0, totalBatches,
      stopReason: 'lease_revoked', errorCode: leaseCheck.errorCode,
    };
  }
  const sl = chronicle?.getActiveSlot?.() ?? v41.getSession().build;
  const node = chronicle?.getCurrentDagNode?.();
  const { zoneLvl, dropLvl: alvl } = resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, node);
  const s = sl.waveSample;
  const sampled = Boolean(s && s.difficulty === sl.difficulty && s.area === alvl && s.zone === zoneLvl &&
    s.boss === (node?.type === 'boss') && Number.isSafeInteger(s.ticks) && Number.isSafeInteger(s.waves) &&
    s.waves > 0 && s.ticks >= s.waves && Number.isInteger(s.players) && s.players >= 1 && s.players <= 8);
  const ticks = sampled ? Math.max(25, 2 * s.ticks / s.waves) : 30000;
  const carry = plan?.pace?.ticks === ticks ? Math.max(0, (plan.seconds * 25 + plan.pace.carry) - (plan.waves ?? 0) * ticks) : 0;
  const boss = node?.type === 'boss';
  const pace = { ticks, carry: carry % ticks, xp: waveXpV4(zoneLvl, boss), boss, players: sampled ? s.players : 1, sampled };

  let loopRes: OfflineBatchLoopResultV41 | null = null;
  await enqueueTrackedSettlementV4('settle_offline', async () => {
    loopRes = await runOfflineBatchesLoopV41(v41, requestedSec, totalBatches, alvl, pace);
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
  settledFrames: { readonly framesSettled: number; readonly wavesSettled?: number; readonly xpGained: number; readonly lootDropsCount: number } | null,
  remainingSec: number,
): string {
  const waves = settledFrames?.wavesSettled ?? Math.max(0, Math.round(receipt.settledSec / 6.5));
  return formatOfflineClaimOutcomeBannerV47({
    stopReason: receipt.stopReason,
    settledBatches: receipt.settledBatches,
    totalBatches: receipt.totalBatches,
    settledSec: receipt.settledSec,
    remainingSec,
    wavesSettled: waves,
    xpGained: settledFrames?.xpGained ?? 0,
    lootChecks: settledFrames?.lootDropsCount ?? 0,
    errorCode: receipt.errorCode,
  }).reportHtmlZh;
}

function notifyOfflineStopToastV41(receipt: OfflineSettlementReceiptV41, remainingSec: number): void {
  const banner = formatOfflineClaimOutcomeBannerV47({
    stopReason: receipt.stopReason,
    settledBatches: receipt.settledBatches,
    totalBatches: receipt.totalBatches,
    settledSec: receipt.settledSec,
    remainingSec,
    wavesSettled: 0,
    xpGained: 0,
    lootChecks: 0,
    errorCode: receipt.errorCode,
  });
  showToast(banner.toastMessageZh, banner.toastTone);
}

// The wallet CAS is authoritative. The host acknowledges only the prefix applied to its own snapshot.
function reconcileOfflinePlan(cr: any, v41: V41LiveSession) {
  const { offlinePlan: plan, accountId, domain, slotId } = v41.getSession();
  if (plan?.snapshotV42) return null;
  if (!plan) return null;
  const key = JSON.stringify([accountId, domain, slotId]);
  const ack = cr.offlineAck?.[key];
  const prior = ack?.firstClaimId === plan.firstClaimId ? ack : null;
  const from = prior?.elapsed ?? Math.floor(plan.seconds * (prior?.done ?? 0) / plan.batches);
  const to = plan.elapsed ?? Math.floor(plan.seconds * plan.done / plan.batches);
  if (from >= to) return null;
  const prefix = (sec: number) => Math.floor(plan.frames * sec / plan.seconds);
  const frames = prefix(to) - prefix(from);
  const settled = cr.v4Session?.settleOfflineFrames?.(frames);
  const wavesSettled = Math.max(0, (plan.waves ?? 0) - (prior?.waves ?? 0));
  const xpGained = wavesSettled * (plan.pace?.xp ?? 0);
  const slot = cr.getActiveSlot?.();
  if (slot && xpGained && creditWaveXpV4(slot, xpGained)) {
    Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    cr.v4Session?.advanceLiveLevel?.(slot.level);
    void syncV41HeroProgressionFromHostSlotV4(slot);
  }
  if (wavesSettled && Game.combat?.belt) {
    supplyClearedWavesV4(Game.combat.belt, [{
      isBossWave: !!plan.pace?.boss, killedEliteCount: 0,
      difficulty: slot?.difficulty, tormentTier: slot?.hellTormentTier,
    }], wavesSettled);
  }
  cr.unclaimedOfflineSeconds = Math.max(cr.getUnclaimedOfflineSeconds(), plan.seconds - from) - (to - from);
  cr.offlineAck = { ...cr.offlineAck, [key]: { firstClaimId: plan.firstClaimId, done: plan.done, elapsed: to, waves: plan.waves } };
  return { framesSettled: frames, lootDropsCount: 0, ...settled, wavesSettled, xpGained };
}
async function applySettledReceiptToHostV41(
  cr: any,
  stage8: any,
  v41: V41LiveSession | null,
  receipt: OfflineSettlementReceiptV41,
  resuming = false,
): Promise<{ readonly remainingSec: number; readonly hostSaved: boolean }> {
  let settledFrames: ReturnType<typeof reconcileOfflinePlan> = null;
  if (resuming && v41?.getSession().offlinePlan?.snapshotV42) {
    if (v41 !== getAlignedV41SessionV4()) return { remainingSec: cr?.getUnclaimedOfflineSeconds?.() ?? 0, hostSaved: false };
    const pNow = v41.getSession().offlinePlan!;
    const remainingSec = pNow.done >= pNow.batches ? 0 : Math.max(cr?.getUnclaimedOfflineSeconds?.() ?? 0, Math.max(0, pNow.seconds - (pNow.elapsed ?? 0)));
    const sl = cr.getActiveSlot?.();
    if (sl) {
      cr.v4Session?.refreshShellBuild?.(sl);
      cr.v4Session?.advanceLiveLevel?.(sl.level);
      cr.v4Session?.syncLoadoutToLiveWorld?.();
      if (pNow.done >= pNow.batches && receipt.stopReason !== 'lease_revoked' && receipt.stopReason !== 'storage_error' && v41.getSession().build.level !== sl.level) {
        await syncV41HeroProgressionFromHostSlotV4(sl);
      }
    }
    const rng = pNow.snapshotV42!.nextRng;
    if (cr.v4Session?.getLiveWorld) cr.v4Session.getLiveWorld().rng = { ...rng };
    cr.projectPandemoniumLedger?.(cr.getActiveRealmObj?.()?.pandemonium);
    const cursor = sl?.waypointOfflineCursorV42;
    if (cursor && sl?.activeWaypointId === cursor.waypointId) sl.waypointWaveNumber = cursor.nextWaveNumber;
    if (stage8) {
      const source = pNow.snapshotV42!.templates[0];
      const label = offlineSourceLabelV42(source).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      const v42Banner = formatOfflineClaimOutcomeBannerV47({
        stopReason: receipt.stopReason, settledBatches: receipt.settledBatches, totalBatches: receipt.totalBatches,
        settledSec: receipt.settledSec, remainingSec, wavesSettled: receipt.settledBatches,
        xpGained: pNow.snapshotV42?.xpGained ?? 0, lootChecks: receipt.settledBatches, errorCode: receipt.errorCode,
        sealed: pNow.done >= pNow.batches && receipt.stopReason !== 'completed',
      });
      stage8.lastReportHtml = `${v42Banner.reportHtmlZh}<p class="text-[11px] text-stone-400 mt-1">离线来源：${label}</p>`;
      if (!receipt.ok) showToast(v42Banner.toastMessageZh, v42Banner.toastTone);
      stage8.renderOfflineModalContent?.();
    }
    if (receipt.settledBatches > 0) Game.combat.enemies = [];
    projectV41LoadoutToHostGameV4(v41);
    renderAll();
    return { remainingSec, hostSaved: receipt.stopReason !== 'storage_error' && receipt.stopReason !== 'lease_revoked' };
  }
  let hostSaved = false;

  if (receipt.settledSec > 0 && cr && v41 && v41 === getAlignedV41SessionV4()) {
    settledFrames = reconcileOfflinePlan(cr, v41);
    projectV41LoadoutToHostGameV4(v41);
    if (receipt.stopReason !== 'lease_revoked') {
      cr.captureLiveGameIntoActiveSlot?.();
      if (cr.hasActiveCharacter?.()) cr.v4Session?.refreshShellBuild?.(cr.getActiveSlot?.());
      try { hostSaved = Boolean(await cr.flushToIdb?.(true)); } catch { hostSaved = false; }
    }
  }
  const hostFlushFailed = receipt.settledSec > 0 && receipt.stopReason !== 'lease_revoked' && !hostSaved;
  const effReceipt: OfflineSettlementReceiptV41 = hostFlushFailed
    ? { ...receipt, ok: false, stopReason: receipt.stopReason === 'completed' ? 'storage_error' : receipt.stopReason, errorCode: receipt.errorCode ?? 'HOST_FLUSH_FAILED' }
    : receipt;
  const remainingSec = cr?.getUnclaimedOfflineSeconds?.() ?? Math.max(0, receipt.requestedSec - receipt.settledSec);
  if (stage8) {
    stage8.lastReportHtml = buildOfflineSettlementReportHtmlV41(effReceipt, settledFrames, remainingSec);
    if (typeof stage8.renderOfflineModalContent === 'function') stage8.renderOfflineModalContent();
  }
  if (!effReceipt.ok) notifyOfflineStopToastV41(effReceipt, remainingSec);
  renderAll();
  return { remainingSec, hostSaved };
}

async function runUnifiedOfflineClaimV41(opts?: UnifiedOfflineClaimOptionsV41): Promise<UnifiedOfflineClaimResultV41> {
  const cr = opts?.chronicle ?? _offlineHostBridge.getChronicle();
  const stage8 = opts?.stage8 ?? _offlineHostBridge.getStage8();
  const live = getAlignedV41SessionV4();
  if (cr && live && checkLeaseAuthorityBeforeWorkV41().ok && reconcileOfflinePlan(cr, live)) {
    projectV41LoadoutToHostGameV4(live);
    cr.captureLiveGameIntoActiveSlot?.();
    await cr.flushToIdb?.(true);
  }
  const livePlan = live?.getSession().offlinePlan;
  const resuming = pendingSnapshotV42(livePlan);
  const hostSec = clampOfflineSecondsV41(cr?.getUnclaimedOfflineSeconds?.() ?? 0);
  const planRemSec = resuming ? clampOfflineSecondsV41(Math.max(1, (livePlan?.seconds ?? 0) - (livePlan?.elapsed ?? 0))) : 0;
  const requestedSec = Math.max(hostSec, planRemSec);
  if (requestedSec < (resuming ? 1 : 5)) {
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
  const v41 = getAlignedV41SessionV4();
  const preSnap = captureOfflinePreClaimSnapshotV43(cr, v41);
  const capturedSlotId = cr?.getActiveSlot?.()?.slotId;
  const capturedGeneration = cr?._archiveGenerationV42;
  const capturedValidity = getShellLeaseHooksV4()?.captureWriteValidityCheck?.();
  const sealFull = opts?.source === 'visibility_resume' || opts?.source === 'button';
  const receipt = await settleOfflineSecondsIntoV41DetailedV4(requestedSec, cr, sealFull);
  if (v41 !== getAlignedV41SessionV4() || capturedSlotId !== cr?.getActiveSlot?.()?.slotId ||
      capturedGeneration !== cr?._archiveGenerationV42 || (resuming && capturedValidity && !capturedValidity())) {
    return { ok: false, claimed: receipt.settledSec > 0, skippedInFlight: false,
      requestedSec, settledSec: receipt.settledSec, remainingSec: cr?.getUnclaimedOfflineSeconds?.() ?? 0,
      settledBatches: receipt.settledBatches, totalBatches: receipt.totalBatches,
      stopReason: 'lease_revoked', hostSaved: false, errorCode: 'LEASE_OR_CHARACTER_CHANGED_BEFORE_PROJECTION' };
  }
  const snapshot = v41?.getSession().offlinePlan?.snapshotV42;
  if (livePlan?.snapshotV42 && resuming && snapshot && receipt.settledBatches > 0 && v41 === getAlignedV41SessionV4()) {
    if (snapshot.heroLevel > livePlan.snapshotV42.heroLevel) {
      Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
    } else {
      supplyClearedWavesV4(Game.combat.belt, snapshot.templates, receipt.settledBatches, snapshot.nextIndex);
    }
  }
  const { remainingSec, hostSaved } = await applySettledReceiptToHostV41(cr, stage8, v41, receipt, resuming);
  const hostFlushFailed = receipt.settledSec > 0 && receipt.stopReason !== 'lease_revoked' && !hostSaved;
  const finalStop = hostFlushFailed && receipt.stopReason === 'completed' ? 'storage_error' : receipt.stopReason;
  const finalErr = hostFlushFailed && !receipt.errorCode ? 'HOST_FLUSH_FAILED' : receipt.errorCode;
  emitOfflineBattleReportLogV43({ cr, v41, before: preSnap, receipt: { ...receipt, stopReason: finalStop, errorCode: finalErr }, remainingSec });
  return {
    ok: receipt.ok && hostSaved && receipt.settledSec >= receipt.requestedSec,
    claimed: receipt.settledSec > 0,
    skippedInFlight: false,
    requestedSec: receipt.requestedSec,
    settledSec: receipt.settledSec,
    remainingSec,
    settledBatches: receipt.settledBatches,
    totalBatches: receipt.totalBatches,
    stopReason: finalStop,
    hostSaved,
    errorCode: finalErr,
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
