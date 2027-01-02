/** .15 / V4.3.0.1 departure/resume bridge. Frozen origins block live RNG only until their committed prefix is drained. */
import { Game } from '../../state.js';
import { toEnvelopeDraftV41 } from '../itemization/intentPlannerV41.js';
import { getAlignedV41SessionV4, getRegisteredV41SessionForHostV4, isEquipmentStorageFullV41, readActiveLootFilterV41,
  resolveEffectiveZoneAndDropLevelsV4 } from './v41SingleSourceBridgeV4.js';
import { liveEconomyContextV42, realmRuntimeBusyV42, realmScopeV42, hasLiveRealmV42 } from './realmLiveRuntimeV42.js';
import { commitOfflineAbortSealV43, commitOfflinePlanV42, sealOfflineDurationV42 } from './offlineTransactionV42.js';
import {
  getOfflineQualificationV42,
  offlineBuildFingerprintV42,
  invalidateOfflineQualificationV42,
  resolveWaypointOfflineQualRuleV491,
} from './offlineQualificationV42.js';
import { isHellExpeditionD15SourceV491 } from './expeditionBossAndRepeatV491.js';
import { hasMatchingExpeditionSampleV42 } from './offlinePlanV42.js';
import { buildOnlineWaveInputFromCombatV42 } from './onlineWaveSettlementV42.js';
import { flushCoalescedOnlineWavesNowV43, hasPendingOnlineWaveSettlementsV42 } from './onlineWaveDispatchV42.js';
import { enqueueTrackedSettlementV4, getShellLeaseHooksV4 } from './shellLeaseRuntimeHooksV4.js';
import { claimRealOfflineRewardsUnifiedV4, isOfflineClaimInFlightV4, offlineSourceLabelV42 } from './v41OfflineClaimCoordinatorV4.js';

let cr: any;
let preparing: Promise<void> | null = null;
let wakePreparingNow: (() => void) | null = null;
let resuming: Promise<void> | null = null;
let away = false;
let lastAutoKickMs = 0;
let durationSealAttemptSeqV43 = 0;
export function bindOfflineLiveRuntimeV42(chronicle: any): void { cr = chronicle; }
export function liveMercenaryIdentityV42() { return { type: Game.mercType, aura: Game.mercAura, sunderEnabled: Game.sunderEnabled }; }
export function offlineRuntimeBlockedV42(): boolean {
  const live = getRegisteredV41SessionForHostV4();
  const sess = live?.getSession();
  const p = sess?.offlinePlan;
  if (away || Boolean(preparing) || Boolean(resuming) || isOfflineClaimInFlightV4()) return true;
  if (!p?.snapshotV42 || p.done >= p.batches) return false;
  if (sess && !p.snapshotV42.durationPending && isEquipmentStorageFullV41(sess)) return false;
  return true;
}
export function kickPendingOfflineIfIdleV43(nowMs: number): void {
  if (preparing || resuming || isOfflineClaimInFlightV4() || Game.paused) return;
  if (!Number.isSafeInteger(nowMs) || nowMs - lastAutoKickMs < 900) return;
  const sess = getRegisteredV41SessionForHostV4()?.getSession();
  const p = sess?.offlinePlan;
  if (!away && (!p?.snapshotV42 || p.done >= p.batches)) return;
  lastAutoKickMs = nowMs;
  void resumeLiveOfflineV42(nowMs);
}
export function invalidateLiveOfflineV42(reason: Parameters<typeof invalidateOfflineQualificationV42>[1]): void {
  const slot = cr?.getActiveSlot?.();
  if (slot) invalidateOfflineQualificationV42(slot, reason);
}
export function readLiveOfflineV42() {
  const s = getRegisteredV41SessionForHostV4()?.getSession();
  const p = s?.offlinePlan;
  const snapshot = p?.snapshotV42;
  if (p && snapshot && p.done < p.batches) {
    let ticks = Math.max(0, p.seconds * 25 - snapshot.consumedTicks);
    let pendingWaves = 0, index = snapshot.nextIndex;
    const cycle = snapshot.templates.reduce((n, t) => n + t.ticks, 0);
    pendingWaves = Math.floor(ticks / cycle) * snapshot.templates.length;
    ticks %= cycle;
    while (ticks >= snapshot.templates[index].ticks) { ticks -= snapshot.templates[index].ticks; pendingWaves++; index = (index + 1) % snapshot.templates.length; }
    const t = snapshot.templates[0];
    return { qualificationText: '已有待领取离线收益（沿用离开时地图记录）', sourceLabel: offlineSourceLabelV42(t),
      settledWaves: p.waves ?? 0, pendingWaves, reason: snapshot.durationPending ? '正在核验本次离线时长，请稍候' : '按离开时最近完整 5 波的战斗记录逐波领取',
      canClaim: !snapshot.durationPending && !preparing && !away && !hasPendingOnlineWaveSettlementsV42() };
  }
  if (!s || !cr?.hasActiveCharacter?.()) return null;
  const eligibility = readLiveOfflineEligibilityV42();
  if (!eligibility) return null;
  const { input, q, unlocked } = eligibility;
  if (input.sourceKind === 'expedition') {
    if (isHellExpeditionD15SourceV491(cr.getActiveSlot?.(), input)) {
      return {
        qualificationText: '地狱远征终章（D15）通关后自动返营重开，不支持单波离线冻结',
        sourceLabel: '远征 · 地狱 D15', settledWaves: p?.waves ?? 0, pendingWaves: 0,
        reason: '如需定点离线挑战巴尔，请切换至已解锁五波古路点【毁灭王座 (wp_a5_baal)】', canClaim: false,
      };
    }
    return {
      qualificationText: unlocked ? '远征离线收益已就绪（已记录当前难度与层数战斗记录）' : '暂无当前难度与层数的远征战斗记录',
      sourceLabel: '远征', settledWaves: p?.waves ?? 0, pendingWaves: 0,
      reason: unlocked ? '当前无待领离线时长' : '请先在线完成匹配的远征波次以记录战斗数据', canClaim: false,
    };
  }
  const rule = resolveWaypointOfflineQualRuleV491(input.difficulty, q?.status, q?.reverifyReason);
  const rounds = q?.completedRounds ?? 0;
  const revWaves = q?.reverifyCompletedWaves ?? 0;
  const defeatLabel = q?.reverifyReason === 'retreat' ? '上次濒危撤离' : '上次战斗失败';
  const qualText = unlocked
    ? '已解锁离线收益（按最近完整 5 波的战斗记录计算）'
    : q?.status === 'reverify_build_changed'
      ? `配装或专精已变更，需重新完成 ${rule.requiredRounds} 轮（已完成 ${revWaves}/${rule.requiredWaves} 波）`
      : q?.status === 'reverify_defeat'
        ? `${defeatLabel}，需重新完成 ${rule.requiredRounds} 轮（已完成 ${revWaves}/${rule.requiredWaves} 波）`
        : rounds > 0
          ? `还差 ${Math.max(1, rule.initialRounds - rounds)} 轮解锁离线收益（已完成 ${rounds}/${rule.initialRounds} 轮）`
          : `暂无离线战斗记录（已完成 0/${rule.initialRounds} 轮）`;
  const reasonText = unlocked
    ? '当前无待领离线时长'
    : q?.status === 'reverify_build_changed' || q?.status === 'reverify_defeat'
      ? `在同一路点同难度重新稳定完成 ${rule.requiredRounds} 轮（${rule.requiredWaves} 波）后恢复离线收益资格`
      : `需在同一路点同难度连续完成 ${rule.initialRounds} 轮共 ${rule.initialWaves} 波，离线收益按最近完整 5 波的战斗记录计算`;
  return {
    qualificationText: qualText,
    sourceLabel: offlineSourceLabelV42(input),
    settledWaves: p?.waves ?? 0,
    pendingWaves: 0,
    reason: reasonText,
    canClaim: false,
  };
}
function waveInputV42(slot: any, curr: any) {
  const { zoneLvl, dropLvl, isTz } = resolveEffectiveZoneAndDropLevelsV4(cr, slot, curr);
  return buildOnlineWaveInputFromCombatV42({ sl: slot, curr, combat: Game.combat,
    zoneLevel: zoneLvl, dropLevel: dropLvl, isTz, playersCount: Game.playersCount || 1, rollByte: 0 });
}
export function liveOfflineFingerprintV42(env: Parameters<typeof toEnvelopeDraftV41>[0]) {
  return offlineBuildFingerprintV42({ ...toEnvelopeDraftV41(env, env.rev), payloadSha256: '' }, liveMercenaryIdentityV42());
}
export function readLiveOfflineEligibilityV42() {
  const env = getAlignedV41SessionV4()?.getSession();
  if (!env || !cr?.hasActiveCharacter?.()) return null;
  // getCurrentDagNode normalizes the host in place; a view must not alter even the active track.
  const slot = JSON.parse(JSON.stringify(cr.getActiveSlot()));
  const node = slot.dagNodes?.find((n: any) => n.nodeId === slot.currentNodeId) ?? slot.dagNodes?.[0];
  const input = waveInputV42(slot, slot.battleTrackMode === 'waypoint' ? null : node);
  const q = input.sourceKind === 'waypoint' ? getOfflineQualificationV42(slot, input,
    liveOfflineFingerprintV42(env)) : null;
  const unlocked = input.sourceKind === 'waypoint' ? q?.status === 'unlocked' && q.effectiveSamples?.length === 5
    : hasMatchingExpeditionSampleV42(slot, input);
  return { input, q, unlocked };
}
function currentInputV42() {
  const slot = cr.getActiveSlot();
  const input = waveInputV42(slot, cr.getCurrentDagNode());
  if (input.sourceKind === 'waypoint' && Game.combat.enemies?.length && Game.combat.enemies.every((e: any) => e.hp <= 0)) {
    const env = getRegisteredV41SessionForHostV4()?.getSession();
    if (env) {
      const q = getOfflineQualificationV42(JSON.parse(JSON.stringify(slot)), input,
        liveOfflineFingerprintV42(env));
      const next = q?.effectiveSamples?.find(s => s.input.waveNumber === slot.waypointWaveNumber);
      if (next) return { ...next.input, heroLevel: input.heroLevel, cycleIndex: slot.waypointCycleIndex, rollByte: 0 };
    }
  }
  return input;
}
export function beginLiveOfflineV42(nowMs: number): Promise<void> {
  if (away || preparing) return preparing ?? Promise.resolve();
  flushCoalescedOnlineWavesNowV43();
  if (!Number.isSafeInteger(nowMs) || Game.paused || !realmScopeV42() || hasLiveRealmV42() || realmRuntimeBusyV42() ||
      hasPendingOnlineWaveSettlementsV42() || Game.combat?._awaitingWaveClearSettle ||
      cr.getActiveSlot()?._manualCampHold || Game.combat?.hero?.hp <= 0) return Promise.resolve();
  const input = currentInputV42();
  if (isHellExpeditionD15SourceV491(cr.getActiveSlot?.(), input)) return Promise.resolve();
  away = true;
  const scope = realmScopeV42();
  const batchId = `departure:${scope}:${nowMs}`;
  const ctx = liveEconomyContextV42(batchId);
  const mercenary = liveMercenaryIdentityV42();
  const lootFilter = readActiveLootFilterV41();
  preparing = (async () => {
    // Yield a cancellable macrotask so same-tick Chrome page-lifecycle freeze suspends before
    // opening an IDB cross-store transaction, while foreground resume wakes immediately without
    // waiting on Chrome's aligned background DOMTimer throttling bucket.
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (wakePreparingNow === finish) wakePreparingNow = null;
        clearTimeout(tid);
        resolve();
      };
      wakePreparingNow = finish;
      const tid = setTimeout(finish, 40);
    });
    await enqueueTrackedSettlementV4('offline_departure', async (writeContext) => {
      if (!ctx.valid()) return;
      const live = getRegisteredV41SessionForHostV4();
      if (!live) return;
      const old = live.getSession().offlinePlan;
      if (old && old.done < old.batches) return;
      try {
        await commitOfflinePlanV42({ ...ctx, writeContext }, input, { seconds: 0, departureAtMs: nowMs, mercenary, lootFilter });
        if (!ctx.valid()) return;
        await live.reloadFromGateway();
      } catch (error) {
        if (error instanceof Error && /OFFLINE_QUALIFICATION_REQUIRED|OFFLINE_SAMPLE_REQUIRED|OFFLINE_SOURCE_UNAVAILABLE|OFFLINE_HELL_EXPEDITION_D15_FORBIDDEN/.test(error.message)) return;
        throw error;
      }
    });
  })().finally(() => { preparing = null; wakePreparingNow = null; });
  return preparing;
}
export function resumeLiveOfflineV42(nowMs: number): Promise<void> {
  wakePreparingNow?.();
  if (resuming) return resuming;
  const p = getRegisteredV41SessionForHostV4()?.getSession().offlinePlan;
  if (!preparing && !away && (!p?.snapshotV42 || p.done >= p.batches)) return Promise.resolve();
  resuming = resumeOfflineV42(nowMs).finally(() => { resuming = null; });
  return resuming;
}
async function resumeOfflineV42(nowMs: number): Promise<void> {
  wakePreparingNow?.();
  await preparing;
  away = false;
  if (!realmScopeV42() || !Number.isSafeInteger(nowMs)) return;
  const live = getRegisteredV41SessionForHostV4();
  if (!live) return;
  const p = live.getSession().offlinePlan;
  if (!p?.snapshotV42 || p.done === p.batches) return;
  if (p.snapshotV42.durationPending) {
    const departure = cr.getActiveSlot()?.offlineDepartureV42;
    const hasMatchingDeparture = Boolean(
      departure && departure.batchId === p.snapshotV42.batchId && Number.isSafeInteger(departure.atMs),
    );
    const seconds = hasMatchingDeparture
      ? Math.min(259200, Math.max(1, Math.floor((nowMs - departure.atMs) / 1000)))
      : 1;
    durationSealAttemptSeqV43 += 1;
    const ctx = liveEconomyContextV42(p.snapshotV42.batchId, durationSealAttemptSeqV43);
    await enqueueTrackedSettlementV4('offline_resume', async (writeContext) => {
      await sealOfflineDurationV42({ ...ctx, writeContext }, seconds);
      await live.reloadFromGateway();
    });
  }
  for (let pass = 0; pass < 24; pass++) {
    if (getShellLeaseHooksV4() && !getShellLeaseHooksV4()?.isActiveForNewWork?.()) break;
    const curPlan = live.getSession().offlinePlan;
    if (!curPlan?.snapshotV42 || curPlan.done >= curPlan.batches) break;
    const res = await claimRealOfflineRewardsUnifiedV4({ chronicle: cr, source: 'visibility_resume' });
    if (res.stopReason === 'stash_full') {
      await sealStashFullOfflineSessionV43(live);
      break;
    }
    if (res.stopReason !== 'batch_limit') break;
  }
}

async function sealStashFullOfflineSessionV43(live: NonNullable<ReturnType<typeof getRegisteredV41SessionForHostV4>>): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await live.reloadFromGateway();
    const pAfter = live.getSession().offlinePlan;
    if (!pAfter?.snapshotV42 || pAfter.done >= pAfter.batches) return;
    const sealCtx = liveEconomyContextV42(pAfter.snapshotV42.batchId, (pAfter.waves ?? 0) + 3000000 + attempt);
    let sealed = false;
    await enqueueTrackedSettlementV4('offline_stash_full_seal', async (writeContext) => {
      try {
        await commitOfflineAbortSealV43({ ...sealCtx, writeContext }, 'STASH_CAPACITY_FULL');
        await live.reloadFromGateway();
        sealed = true;
      } catch {
        sealed = false;
      }
    });
    if (sealed) return;
  }
}
