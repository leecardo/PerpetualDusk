/**
 * PerpetualDusk V4.2 / V4.3 (v4.3.0.19) · Online Wave Cross-Store Dispatch & Coalesced Checkpoint Helpers
 * Pure Zero-DOM lightweight delegation keeping `shellLiveCombatDriverV4.ts` well below 24 KB.
 */

import { getUiHooks, pushLog, renderAll } from '../../ports.js';
import { Game } from '../../state.js';
import { tryRestoreRollingBuffersV4 } from './shellArchiveCodecV4.js';
import {
  musterSlotBeltAtCampV491,
  projectSlotBeltToCombatV491,
  willNextOnlineWaveTriggerIntervalSupplyV491,
} from './beltPersistenceV491.js';
import { holdSlotAtCampV4, nextLogicalClockMsV4 } from './shellDagAndSlotsV4.js';
import { queueWaveProgressV45, type QueuedWaveV45, type WaveProgressV45 } from './onlineWaveProgressV45.js';
import { restoreCombatStatusFromSlotSnapshotV46 } from './enemyThreatLiveRuntimeV46.js';
import {
  flushCoalescedOnlineWavesNowV43,
  scheduleOrFlushOnlineWaveTaskV43,
  shouldFlushWaveImmediatelyV43,
} from './onlineWaveCoalescerV43.js';
import {
  applyHostMaterialsToStage7AndRealmV42,
  commitOnlineWaveCrossStoreV42,
  type CommitOnlineWaveCrossStoreResultV42,
  type SingleWaveSettlementPlanV42,
} from './onlineWaveSettlementV42.js';
import { enqueueTrackedSettlementV4, getShellLeaseHooksV4 } from './shellLeaseRuntimeHooksV4.js';
import { AutoCruiseCore, Stage7Runtime } from './shellStage7And8FacadeV4.js';
import {
  announceCommittedWaveDropsV42,
  getRegisteredV41SessionForHostV4,
  getRegisteredV41StorageAdapterForHostV4,
  projectV41LoadoutToHostGameV4,
  readActiveLootFilterV41,
} from './v41SingleSourceBridgeV4.js';
import { liveMercenaryIdentityV42 } from './offlineLiveRuntimeV42.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';

export { bindOnlineWaveFlushSchedulerV43, flushCoalescedOnlineWavesNowV43 } from './onlineWaveCoalescerV43.js';

export function canCrossStoreOnlineWaveV491(chronicle: any, sl: any): boolean {
  const v41 = getRegisteredV41SessionForHostV4();
  const v41Adapter = getRegisteredV41StorageAdapterForHostV4();
  const hostAdapter = chronicle?.getStorageAdapter?.();
  return Boolean(
    v41 && v41Adapter?.applyIntent && hostAdapter?.loadRollingBufferDetailed && chronicle?.lastCrc32
    && sl?._v41SlotId && sl._v41SlotId === v41.getSession().slotId,
  );
}

let _pendingOnlineWaves = 0;
let _onlineDispatchOrdinalV43 = 0;

// 慢存储时限制领先的波次；已排队的结算仍按原顺序完整提交。
export function isOnlineWaveQueueFullV42(): boolean {
  return _pendingOnlineWaves >= 3;
}

export function hasPendingOnlineWaveSettlementsV42(): boolean {
  return _pendingOnlineWaves > 0;
}

export function getPendingOnlineWaveCountV491(): number {
  return _pendingOnlineWaves;
}

function nextOnlineWaveBatchIdV43(slotId: string): string {
  _onlineDispatchOrdinalV43 += 1;
  return `online-wave-v43:${slotId}:${nextLogicalClockMsV4()}:${_onlineDispatchOrdinalV43}`;
}

async function resyncHostBufferPointersIfValidV43(chronicle: any, valid: () => boolean): Promise<boolean> {
  if (!valid() || !chronicle?.getStorageAdapter) return false;
  const restored = await tryRestoreRollingBuffersV4(chronicle.getStorageAdapter());
  if (!restored.restored || !valid()) return false;
  chronicle.lastCrc32 = restored.bundle.checksumCrc32;
  chronicle.activeBufferTag = restored.bundle.bufferTag === 'A' ? 'B' : 'A';
  nextLogicalClockMsV4(restored.bundle.savedAt);
  return true;
}

export function recordActUnlockOnBossClearV42(sl: any, curr: any, isBossWave: boolean): void {
  if (!isBossWave || !curr?.act) return;
  const actNum = Math.max(1, Math.min(5, Number(curr.act)));
  const diffKey = sl?.difficulty === 'hell' ? 'hell' : sl?.difficulty === 'nightmare' ? 'nightmare' : 'normal';
  if (!sl.unlockedActsByDiff || typeof sl.unlockedActsByDiff !== 'object') {
    sl.unlockedActsByDiff = { normal: [], nightmare: [], hell: [] };
  }
  if (!Array.isArray(sl.unlockedActsByDiff[diffKey])) sl.unlockedActsByDiff[diffKey] = [];
  if (!sl.unlockedActsByDiff[diffKey].includes(actNum)) {
    sl.unlockedActsByDiff[diffKey].push(actNum);
    sl.unlockedActsByDiff[diffKey].sort((a: number, b: number) => a - b);
  }
  if (!Array.isArray(sl.unlockedWaypointActs)) sl.unlockedWaypointActs = [];
  if (!sl.unlockedWaypointActs.includes(actNum)) sl.unlockedWaypointActs.push(actNum);
}

function handleFailedOnlineWaveCommitV42(
  errorCode: string | undefined, chronicle: any, sl: any, v41: any, releasePending: () => void,
): void {
  if (errorCode === 'STASH_CAPACITY_FULL') {
    releasePending();
    flushCoalescedOnlineWavesNowV43();
    if (v41 === getRegisteredV41SessionForHostV4() && chronicle.getActiveSlot?.() === sl) {
      holdSlotAtCampV4(sl);
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      if (Game.combat) {
        Game.combat.enemies = [];
      }
      musterSlotBeltAtCampV491(sl, Game.combat);
      chronicle.syncDagToLegacyMapNodes();
      chronicle.syncLedgerScopesAndSave?.();
      renderAll();
      pushLog('共享仓库已满（500件），已安全返营暂停挂机；清理仓库后可继续征战。', 'text-amber-200');
    }
    return;
  }
  throw new Error(errorCode ?? 'ONLINE_WAVE_XSTORE_FAILED');
}

function isRetryableConcurrentWaveErrorV43(msg: string): boolean {
  return (
    msg.includes('目标角色或版本已变化') ||
    msg.includes('宿主版本已变化') ||
    msg.includes('共享仓库指针已变化')
  );
}

async function commitOnlineWaveWithSelfHealV43(params: {
  readonly chronicle: any;
  readonly progress: QueuedWaveV45;
  readonly v41: any;
  readonly v41Adapter: any;
  readonly sl: any;
  readonly plan: SingleWaveSettlementPlanV42;
  readonly rollFromEnvelopeRng: boolean;
  readonly sampleTicks: number;
  readonly mercenary: unknown;
  readonly capturedMusterEpoch: number;
  readonly leaseValid: () => boolean;
  readonly writeContext?: any;
}): Promise<{ readonly before: any; readonly res: CommitOnlineWaveCrossStoreResultV42 }> {
  const { chronicle, v41, v41Adapter, sl, plan, rollFromEnvelopeRng, sampleTicks, mercenary, capturedMusterEpoch, leaseValid } = params;
  const attemptOnce = async () => {
    const before = v41.getSession();
    try {
      const res = await commitOnlineWaveCrossStoreV42({
        cr: chronicle,
        v41,
        adapter: v41Adapter,
        plan,
        rollFromEnvelopeRng,
        lootFilter: readActiveLootFilterV41(),
        progress: params.progress,
        sampleTicks,
        mercenary,
        capturedMusterEpoch,
        runOrBatchId: nextOnlineWaveBatchIdV43(String(sl.slotId || 'slot_1')),
        sequence: before.claimWatermark + 1,
        valid: leaseValid,
        writeContext: params.writeContext,
      });
      return { before, res };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (isRetryableConcurrentWaveErrorV43(msg)) {
        return {
          before,
          res: {
            ok: false,
            idempotentReplay: false,
            errorCode: 'CONCURRENT_SLOT_REV_CHANGED',
            prevWorldEventPct: 0,
          },
        };
      }
      throw err;
    }
  };

  const first = await attemptOnce();
  if (first.res.ok) return first;
  if (
    (first.res.errorCode === 'HOST_VERSION_MISMATCH' ||
      first.res.errorCode === 'TX_PAYLOAD_CONFLICT' ||
      first.res.errorCode === 'CONCURRENT_SLOT_REV_CHANGED') &&
    leaseValid()
  ) {
    await resyncHostBufferPointersIfValidV43(chronicle, leaseValid);
    await v41.reloadFromGateway();
    return attemptOnce();
  }
  return first;
}

function finalizeCommittedOnlineWaveUiV43(params: {
  readonly chronicle: any;
  readonly sess: V4LiveRuntimeSession;
  readonly sl: any;
  readonly v41: any;
  readonly before: any;
  readonly res: CommitOnlineWaveCrossStoreResultV42;
  readonly plan: SingleWaveSettlementPlanV42;
  readonly releasePending: () => void;
  readonly onWaveDrained?: () => void;
}): void {
  const { chronicle, sess, sl, v41, before, res, plan, releasePending, onWaveDrained } = params;
  const after = v41.getSession();
  const world = sess.getLiveWorld();
  projectV41LoadoutToHostGameV4(v41);
  if (res.hostMaterials) {
    const anns = applyHostMaterialsToStage7AndRealmV42(
      res.hostMaterials,
      res.prevWorldEventPct,
      Stage7Runtime,
      chronicle.realms[`${sl.realm}:${sl.seasonId || 'standard'}`],
    );
    for (const a of anns) pushLog(a.message, a.style);
  }
  const actualGold = Math.max(0, after.wallet.gold - before.wallet.gold);
  const settledGold = (res.effectivePlan ?? plan).v41Rewards.goldGain;
  announceCommittedWaveDropsV42(v41, before, after, actualGold || settledGold);
  releasePending();
  if (_pendingOnlineWaves === 0) {
    world.rng = { ...world.rng, lootAndForge: after.runtime.rng.lootAndForge };
    if (chronicle.getActiveSlot?.() === sl) onWaveDrained?.();
  }
  getUiHooks().renderHud?.();
  getUiHooks().renderBattleDynamic?.(true);
}

export function dispatchOnlineWaveSettlementV42(
  chronicle: any,
  sess: V4LiveRuntimeSession,
  sl: any,
  plan: SingleWaveSettlementPlanV42,
  onWaveDrained?: () => void,
  rollFromEnvelopeRng = false,
  beforeClear?: WaveProgressV45,
): void {
  const v41 = getRegisteredV41SessionForHostV4();
  const v41Adapter = getRegisteredV41StorageAdapterForHostV4();
  const hostAdapter = chronicle?.getStorageAdapter?.();
  const canCrossStore = Boolean(
    v41 && v41Adapter?.applyIntent && hostAdapter?.loadRollingBufferDetailed && chronicle.lastCrc32 &&
    sl?._v41SlotId && sl._v41SlotId === v41.getSession().slotId,
  );
  const hooks = getShellLeaseHooksV4();
  const captured = hooks?.captureWriteValidityCheck ? hooks.captureWriteValidityCheck() : () => true;
  if (!canCrossStore || !v41 || !v41Adapter || !captured) {
    beforeClear?.(sl);
    if (Game.combat) Game.combat._awaitingWaveClearSettle = false;
    Game.paused = true;
    pushLog('无法安全结算本波，已暂停。请恢复存储和角色绑定后重新读档。', 'text-red-300');
    return;
  }
  const navEpochAtQueue = Number(sl?.navEpochV48 || 0);
  const musterEpochAtQueue = Number(sl?.beltMusterEpochV491 || 0);
  const wave = queueWaveProgressV45(sl, beforeClear);
  const leaseValid = () => wave.current() && captured() && v41 === getRegisteredV41SessionForHostV4()
    && v41Adapter === getRegisteredV41StorageAdapterForHostV4() && (!chronicle.getActiveSlot || chronicle.getActiveSlot() === sl)
    && sl._v41SlotId === v41.getSession().slotId;
  const abortWave = () => {
    wave.abort();
    if (Game.combat) Game.combat._awaitingWaveClearSettle = false;
    if (Number(sl?.beltMusterEpochV491 || 0) === musterEpochAtQueue && chronicle.getActiveSlot?.() === sl) {
      projectSlotBeltToCombatV491(sl, Game.combat);
    }
    if (Number(sl?.navEpochV48 || 0) === navEpochAtQueue && chronicle.getActiveSlot?.() === sl) {
      restoreCombatStatusFromSlotSnapshotV46(Game.combat, sl);
    }
  };
  let published = false;
  const willSupply = willNextOnlineWaveTriggerIntervalSupplyV491(sl, plan.difficulty, _pendingOnlineWaves);
  _pendingOnlineWaves += 1;
  let released = false;
  const releasePending = () => { if (!released) { released = true; _pendingOnlineWaves = Math.max(0, _pendingOnlineWaves - 1); } };
  const sampleTicks = sl.waveTicks;
  const mercenary = liveMercenaryIdentityV42();
  const curSess = v41.getSession();
  const immediate = shouldFlushWaveImmediatelyV43(plan, curSess.stash?.length ?? 0, curSess.inventory.length, willSupply);

  const preOp = hooks?.beginOperation ? hooks.beginOperation('online_wave_xstore') : undefined;
  if (preOp === null) { abortWave(); releasePending(); return; }
  scheduleOrFlushOnlineWaveTaskV43(immediate, () => {
    void enqueueTrackedSettlementV4('online_wave_xstore', async (writeContext) => {
      if (!leaseValid()) return;
      const { before, res } = await commitOnlineWaveWithSelfHealV43({
        chronicle, v41, v41Adapter, sl, plan, rollFromEnvelopeRng, sampleTicks, mercenary,
        capturedMusterEpoch: musterEpochAtQueue, leaseValid, progress: wave, writeContext,
      });
      if (!res.ok) { abortWave(); handleFailedOnlineWaveCommitV42(res.errorCode, chronicle, sl, v41, releasePending); return; }
      published = true;
      if (v41 !== getRegisteredV41SessionForHostV4() || res.idempotentReplay) {
        if (Game.combat) Game.combat._awaitingWaveClearSettle = false;
        releasePending();
        return;
      }
      finalizeCommittedOnlineWaveUiV43({ chronicle, sess, sl, v41, before, res, plan, releasePending, onWaveDrained });
    }, preOp).then(ok => {
      if (!published) abortWave();
      if (!ok && chronicle.getActiveSlot?.() === sl && v41 === getRegisteredV41SessionForHostV4()) Game.paused = true;
      releasePending();
    });
  });
}
