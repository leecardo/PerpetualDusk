/**
 * PerpetualDusk V4.2 / V4.3 (v4.3.0.19) · Online Wave Cross-Store Dispatch & Coalesced Checkpoint Helpers
 * Pure Zero-DOM lightweight delegation keeping `shellLiveCombatDriverV4.ts` well below 24 KB.
 */

import { getUiHooks, pushLog, renderAll } from '../../ports.js';
import { Game } from '../../state.js';
import { tryRestoreRollingBuffersV4 } from './shellArchiveCodecV4.js';
import { holdSlotAtCampV4, nextLogicalClockMsV4 } from './shellDagAndSlotsV4.js';
import { normalizePandemoniumLedgerV42 } from './materialLedgerAndDropsV42.js';
import {
  flushCoalescedOnlineWavesNowV43,
  scheduleOrFlushOnlineWaveTaskV43,
  shouldFlushWaveImmediatelyV43,
} from './onlineWaveCoalescerV43.js';
import {
  applyHostMaterialsToStage7AndRealmV42,
  commitOnlineWaveCrossStoreV42,
  resolvePlannedWaveHostMaterialsV42,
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
  settleWaveLootIntoV41SessionV4,
} from './v41SingleSourceBridgeV4.js';
import { liveMercenaryIdentityV42 } from './offlineLiveRuntimeV42.js';
import { recordClearedWaveV4 } from './waveProgressionV4.js';
import type { V4LiveRuntimeSession } from './v4LiveSession.js';

export { bindOnlineWaveFlushSchedulerV43, flushCoalescedOnlineWavesNowV43 } from './onlineWaveCoalescerV43.js';

let _pendingOnlineWaves = 0;
let _onlineDispatchOrdinalV43 = 0;

export function hasPendingOnlineWaveSettlementsV42(): boolean {
  return _pendingOnlineWaves > 0;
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

export function settleOnlineWaveFallbackV42(
  chronicle: any,
  sess: V4LiveRuntimeSession,
  plan: SingleWaveSettlementPlanV42,
): void {
  const realmObj = chronicle.getActiveRealmObj?.();
  const prevLedger = normalizePandemoniumLedgerV42(realmObj?.pandemonium ?? Stage7Runtime);
  const hostMat = resolvePlannedWaveHostMaterialsV42(plan, prevLedger, sess.getLiveWorld().rng);
  sess.getLiveWorld().rng = hostMat.nextStreams;
  const anns = applyHostMaterialsToStage7AndRealmV42(hostMat, prevLedger.worldEventPct, Stage7Runtime, realmObj);
  for (const a of anns) pushLog(a.message, a.style);
  settleWaveLootIntoV41SessionV4({
    areaLevel: plan.input.dropLevel,
    isBoss: plan.input.isBossWave,
    playersCount: plan.input.playersCount,
    rollByte: plan.input.rollByte,
    lootContextV42: plan.lootContextV42,
    guaranteedFixedEmbers: plan.emberSettlement.guaranteedEmber,
  });
  chronicle.syncLedgerScopesAndSave?.();
}

function handleFailedOnlineWaveCommitV42(
  errorCode: string | undefined,
  chronicle: any,
  sess: V4LiveRuntimeSession,
  sl: any,
  v41: any,
  plan: SingleWaveSettlementPlanV42,
  releasePending: () => void,
  onWaveDrained?: () => void,
): void {
  if (errorCode === 'STASH_CAPACITY_FULL') {
    releasePending();
    flushCoalescedOnlineWavesNowV43();
    if (v41 === getRegisteredV41SessionForHostV4() && chronicle.getActiveSlot?.() === sl) {
      holdSlotAtCampV4(sl);
      AutoCruiseCore.wavesClearedInCurrentNode = 0;
      if (Game.combat) Game.combat.enemies = [];
      chronicle.syncDagToLegacyMapNodes();
      chronicle.syncLedgerScopesAndSave?.();
      renderAll();
      pushLog('共享仓库已满（500件），已安全返营暂停挂机；清理仓库后可继续征战。', 'text-amber-200');
    }
    return;
  }
  if (errorCode === 'HOST_NOT_RESTORED' || errorCode === 'HOST_SLOT_MAPPING_AMBIGUOUS') {
    settleOnlineWaveFallbackV42(chronicle, sess, plan);
    releasePending();
    if (_pendingOnlineWaves === 0 && chronicle.getActiveSlot?.() === sl) onWaveDrained?.();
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
  readonly v41: any;
  readonly v41Adapter: any;
  readonly sl: any;
  readonly plan: SingleWaveSettlementPlanV42;
  readonly rollFromEnvelopeRng: boolean;
  readonly sampleTicks: number;
  readonly mercenary: unknown;
  readonly leaseValid: () => boolean;
}): Promise<{ readonly before: any; readonly res: CommitOnlineWaveCrossStoreResultV42 }> {
  const { chronicle, v41, v41Adapter, sl, plan, rollFromEnvelopeRng, sampleTicks, mercenary, leaseValid } = params;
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
        sampleTicks,
        mercenary,
        runOrBatchId: nextOnlineWaveBatchIdV43(String(sl.slotId || 'slot_1')),
        sequence: before.claimWatermark + 1,
        valid: leaseValid,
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

export function dispatchOnlineWaveSettlementV42(
  chronicle: any,
  sess: V4LiveRuntimeSession,
  sl: any,
  plan: SingleWaveSettlementPlanV42,
  onWaveDrained?: () => void,
  rollFromEnvelopeRng = false,
): void {
  const v41 = getRegisteredV41SessionForHostV4();
  const v41Adapter = getRegisteredV41StorageAdapterForHostV4();
  const hostAdapter = chronicle?.getStorageAdapter?.();
  const canCrossStore = Boolean(
    v41 &&
    v41Adapter?.applyIntent &&
    hostAdapter?.loadRollingBufferDetailed &&
    chronicle?.lastCrc32 &&
    sl?._v41SlotId &&
    sl._v41SlotId === v41.getSession().slotId,
  );
  if (!canCrossStore || !v41 || !v41Adapter) {
    settleOnlineWaveFallbackV42(chronicle, sess, plan);
    recordClearedWaveV4(sl, plan.input.zoneLevel, plan.input.dropLevel, plan.input.isBossWave, plan.input.playersCount);
    return;
  }
  _pendingOnlineWaves += 1;
  let released = false;
  const releasePending = () => {
    if (!released) {
      released = true;
      _pendingOnlineWaves = Math.max(0, _pendingOnlineWaves - 1);
    }
  };
  const sampleTicks = sl.waveTicks;
  const mercenary = liveMercenaryIdentityV42();
  const curSess = v41.getSession();
  const immediate = shouldFlushWaveImmediatelyV43(plan, curSess.stash?.length ?? 0, curSess.inventory.length);

  scheduleOrFlushOnlineWaveTaskV43(immediate, () => {
    void enqueueTrackedSettlementV4('online_wave_xstore', async () => {
      const leaseValid = getShellLeaseHooksV4()?.captureWriteValidityCheck?.() ?? (() => true);
      const { before, res } = await commitOnlineWaveWithSelfHealV43({
        chronicle, v41, v41Adapter, sl, plan, rollFromEnvelopeRng, sampleTicks, mercenary, leaseValid,
      });
      if (!res.ok) {
        handleFailedOnlineWaveCommitV42(res.errorCode, chronicle, sess, sl, v41, plan, releasePending, onWaveDrained);
        return;
      }
      if (v41 !== getRegisteredV41SessionForHostV4() || res.idempotentReplay) {
        releasePending();
        return;
      }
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
      getUiHooks().renderBattleDynamic?.();
    }).finally(releasePending);
  });
}
