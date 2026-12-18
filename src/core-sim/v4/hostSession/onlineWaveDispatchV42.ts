/**
 * PerpetualDusk V4.2 (v4.2.0.10) · Online Wave Cross-Store Dispatch & Act Unlock Helpers
 * Pure Zero-DOM lightweight delegation keeping `shellLiveCombatDriverV4.ts` well below 24 KB.
 */

import { getUiHooks, pushLog, renderAll } from '../../ports.js';
import { Game } from '../../state.js';
import { holdSlotAtCampV4 } from './shellDagAndSlotsV4.js';
import { normalizePandemoniumLedgerV42 } from './materialLedgerAndDropsV42.js';
import {
  applyHostMaterialsToStage7AndRealmV42,
  commitOnlineWaveCrossStoreV42,
  resolvePlannedWaveHostMaterialsV42,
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

let _pendingOnlineWaves = 0;

export function hasPendingOnlineWaveSettlementsV42(): boolean {
  return _pendingOnlineWaves > 0;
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

export function dispatchOnlineWaveSettlementV42(
  chronicle: any,
  sess: V4LiveRuntimeSession,
  sl: any,
  plan: SingleWaveSettlementPlanV42,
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
  const sampleTicks = sl.waveTicks;
  const mercenary = liveMercenaryIdentityV42();
  void enqueueTrackedSettlementV4('online_wave_xstore', async () => {
    const before = v41.getSession();
    const leaseValid = getShellLeaseHooksV4()?.captureWriteValidityCheck?.() ?? (() => true);
    const res = await commitOnlineWaveCrossStoreV42({
      cr: chronicle,
      v41,
      adapter: v41Adapter,
      plan,
      lootFilter: readActiveLootFilterV41(),
      sampleTicks, mercenary,
      runOrBatchId: `online-claim-v2:${sl.slotId}`,
      sequence: before.claimWatermark + 1,
      valid: leaseValid,
    });
    if (!res.ok) {
      if (res.errorCode === 'STASH_CAPACITY_FULL') {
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
      if (res.errorCode === 'HOST_NOT_RESTORED' || res.errorCode === 'HOST_SLOT_MAPPING_AMBIGUOUS') {
        settleOnlineWaveFallbackV42(chronicle, sess, plan);
        return;
      }
      throw new Error(res.errorCode ?? 'ONLINE_WAVE_XSTORE_FAILED');
    }
    if (v41 !== getRegisteredV41SessionForHostV4() || res.idempotentReplay) return;
    const after = v41.getSession();
    // Only loot is owned by settlement; switching maps may already have advanced encounter/combat streams.
    const world = sess.getLiveWorld();
    world.rng = { ...world.rng, lootAndForge: after.runtime.rng.lootAndForge };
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
    announceCommittedWaveDropsV42(v41, before, after, actualGold || plan.v41Rewards.goldGain);
    getUiHooks().renderHud?.();
    getUiHooks().renderBattleDynamic?.();
  }).finally(() => { _pendingOnlineWaves -= 1; });
}
