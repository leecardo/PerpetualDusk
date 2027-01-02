/** .15 live realm driver: one committed frame at a time, never respawn a saved wave. */
import { Game } from '../../state.js';
import { pushLog, renderAll, showToast } from '../../ports.js';
import { isEquipmentStorageFullV41 } from '../itemization/stashAndCombatIntentsV41.js';
import { realmRewardSpaceNeededV42, type FrozenRealmRewardV42 } from './realmEncounterRewardsV42.js';
import { toEnvelopeDraftV41 } from '../itemization/intentPlannerV41.js';
import { getRegisteredV41SessionForHostV4, getRegisteredV41StorageAdapterForHostV4,
  projectV41LoadoutToHostGameV4, readActiveLootFilterV41 } from './v41SingleSourceBridgeV4.js';
import { enqueueTrackedSettlementV4, getShellLeaseHooksV4 } from './shellLeaseRuntimeHooksV4.js';
import { normalizePandemoniumLedgerV42 } from './materialLedgerAndDropsV42.js';
import { quoteRealmPaymentV42, quoteSingleKeyCraftV42, type RealmPaymentKindV42 } from './paymentQuotesAndEmbersV42.js';
import { commitSingleKeyCraftV42, type EconomyTxBaseContextV42 } from './materialCrossStoreTxV42.js';
import { abandonRealmEncounterV42, claimRealmSunderV42, commitRealmWaveClearV42, getRealmSunderChoicesV42,
  openRealmEncounterV42, prepareRealmWaveClearV42, saveRealmCheckpointV42 } from './realmEncounterCoordinatorV42.js';
import { captureRealmCheckpointV42, readRealmCharacterStateV42, restoreRealmCheckpointV42,
  type RealmClaimSelectionV42, type RealmCharacterStateV42 } from './realmEncounterStateV42.js';
import { projectRealmStateToStage7V42 } from './realmEncounterStageBridgeV42.js';
import { Stage7Runtime } from './shellStage7And8FacadeV4.js';
import { hasPendingOnlineWaveSettlementsV42 } from './onlineWaveDispatchV42.js';
import type { EndgameRealmKindV42 } from './waypointAndRealmCatalogV42.js';
import { createEnemyStatusRuntimeStateV42 } from './enemyAffixAndCurseRuntimeV42.js';
import { isAtD0CampMusterV491, musterSlotBeltAtCampV491, projectSlotBeltToCombatV491 } from './beltPersistenceV491.js';
import { reaperMechanicsV42 } from './realmEncounterWavesV42.js';

let cr: any;
let busy = false;
const blockedScopes = new Set<string>();
let restoredScope = '';
export function bindRealmLiveRuntimeV42(chronicle: any): void { cr = chronicle; }
export function clearRealmLiveCacheForDeletedSlotV48(hostSlotId?: string, v41SlotId?: string): void {
  for (const sc of [...blockedScopes]) {
    if ((hostSlotId && sc.includes(`:${hostSlotId}:`)) || (v41SlotId && sc.includes(`:${v41SlotId}:`))) blockedScopes.delete(sc);
  }
  if ((hostSlotId && restoredScope.includes(`:${hostSlotId}:`)) || (v41SlotId && restoredScope.includes(`:${v41SlotId}:`))) restoredScope = '';
}
export function realmRuntimeBusyV42(): boolean { return busy || blockedScopes.has(realmScopeV42()); }
function rewardSpaceWarning(reward: FrozenRealmRewardV42): string {
  const s = getRegisteredV41SessionForHostV4()!.getSession();
  const needed = realmRewardSpaceNeededV42(s, reward);
  if (!needed) return '';
  const reason = isEquipmentStorageFullV41(s) ? '共享仓库已满（500件）' : '装备空间不足';
  return `秘境本波已通关，奖励已保存。${reason}，请在随身背包或共享仓库再腾出 ${needed} 格，战斗运行时将自动续领。`;
}
export function realmNavigationBlockedV42(notifyToast = false): boolean {
  const e = liveRealmStateV42().encounter;
  const locked = Boolean(e || realmRuntimeBusyV42() || Stage7Runtime.activeSpecialEncounter);
  if (locked && notifyToast) {
    if (!e && blockedScopes.has(realmScopeV42())) {
      showToast('当前角色结算未完成，请刷新页面恢复存档后再出发。', 'warn');
      return true;
    }
    const message = e?.phase === 'settling' && e.frozenReward
      ? rewardSpaceWarning(e.frozenReward) || '秘境奖励待结算，请恢复战斗或在工坊 → 终局圣坛中续领。'
      : '正在挑战终局特殊秘境，请先完成或撤离当前秘境。';
    showToast(message, 'warn');
  }
  return locked;
}
export function realmScopeV42(): string {
  const v = getRegisteredV41SessionForHostV4();
  const s = v?.getSession();
  const slot = cr?.getActiveSlot?.();
  return s && slot?._v41SlotId === s.slotId && slot._v41CreatedLogicalMs === s.heroMeta.createdLogicalMs
    ? `${s.accountId}:${s.domain}:${slot.slotId}:${s.slotId}:${s.heroMeta.createdLogicalMs}:${cr._archiveGenerationV42 ?? 0}` : '';
}
export function liveRealmStateV42(): RealmCharacterStateV42 {
  const s = getRegisteredV41SessionForHostV4()?.getSession();
  return s && realmScopeV42() ? readRealmCharacterStateV42(cr.getActiveRealmObj(), `${s.slotId}:${s.heroMeta.createdLogicalMs}`)
    : { encounter: null, victories: {}, sunderEntitlement: null };
}
export function hasLiveRealmV42(): boolean { return Boolean(liveRealmStateV42().encounter); }
export function liveEconomyContextV42(runOrBatchId: string, sequence = 0): EconomyTxBaseContextV42 {
  const v41 = getRegisteredV41SessionForHostV4();
  const adapter = getRegisteredV41StorageAdapterForHostV4();
  const scope = realmScopeV42();
  const check = getShellLeaseHooksV4()?.captureWriteValidityCheck?.() ?? (() => !getShellLeaseHooksV4());
  if (!v41 || !adapter || !scope || !check()) throw new Error('LEASE_OR_CHARACTER_UNAVAILABLE');
  const { accountId, domain, slotId } = v41.getSession();
  return { cr, adapter, coord: { accountId, domain, slotId }, runOrBatchId, sequence,
    valid: () => check() && scope === realmScopeV42() && v41 === getRegisteredV41SessionForHostV4() };
}
export function liveRealmQuoteV42(realmKind: EndgameRealmKindV42, requestedPaymentKind?: RealmPaymentKindV42, forceSummon = false) {
  const s = getRegisteredV41SessionForHostV4()?.getSession();
  const slot = cr?.getActiveSlot?.();
  const pending = s?.offlinePlan && s.offlinePlan.done < s.offlinePlan.batches;
  return quoteRealmPaymentV42({ realmKind, requestedPaymentKind, forceSummon,
    stashFull: s && isEquipmentStorageFullV41(s),
    difficulty: slot?.difficulty ?? 'normal', tormentTier: slot?.hellTormentTier ?? 0,
    clearedCurrentDifficulty: slot?.clearedDifficulties?.includes(slot.difficulty) ?? false,
    wallet: s?.wallet ?? { gold: 0, arcaneDust: 0, worldstoneEmbers: 0 },
    ledger: normalizePandemoniumLedgerV42(cr?.getActiveRealmObj?.()?.pandemonium),
    hasActiveLease: Boolean(realmScopeV42()) && (!getShellLeaseHooksV4() || Boolean(getShellLeaseHooksV4()?.isActiveForNewWork?.())),
    isHeroDead: Boolean(slot?.isFallenHardcore || Game.combat?.hero?.hp <= 0),
    hasActiveSpecialEncounter: hasLiveRealmV42() || Boolean(cr?.getActiveRealmObj?.()?.activeEncounterTxV42), hasPendingSettlement: realmRuntimeBusyV42() || Boolean(pending) || hasPendingOnlineWaveSettlementsV42(),
    atSafeWaveBoundary: (slot?.battleTrackMode !== 'waypoint' && cr?.getCurrentDagNode?.()?.depth === 0) ||
      Boolean(Game.combat?.enemies?.length && Game.combat.enemies.every((e: any) => e.hp <= 0)) });
}
export function liveKeyQuotesV42() {
  const s = getRegisteredV41SessionForHostV4()?.getSession();
  return (['terror', 'hate', 'destruction'] as const).map(keyId => quoteSingleKeyCraftV42({ keyId,
    difficulty: cr?.getActiveSlot?.()?.difficulty, wallet: s?.wallet ?? { arcaneDust: 0 },
    ledger: normalizePandemoniumLedgerV42(cr?.getActiveRealmObj?.()?.pandemonium),
    hasActiveLease: Boolean(realmScopeV42()) && (!getShellLeaseHooksV4() || Boolean(getShellLeaseHooksV4()?.isActiveForNewWork?.())),
    hasPendingTransaction: realmRuntimeBusyV42() || hasLiveRealmV42() || Boolean(s?.offlinePlan && s.offlinePlan.done < s.offlinePlan.batches), isHeroDead: Boolean(cr?.getActiveSlot?.()?.isFallenHardcore) }));
}
export function liveSunderChoicesV42() {
  const s = getRegisteredV41SessionForHostV4()?.getSession();
  return s ? getRealmSunderChoicesV42({ ...toEnvelopeDraftV41(s, s.rev), payloadSha256: '' }) : [];
}
export function restoreLiveRealmV42(): boolean {
  const state = liveRealmStateV42();
  projectRealmStateToStage7V42(Stage7Runtime, state);
  if (!state.encounter || !cr || cr.getActiveSlot()?.isFallenHardcore) return false;
  restoreRealmCheckpointV42(state.encounter, cr.v4Session.getLiveWorld(), Game.combat);
  restoredScope = `${realmScopeV42()}:${state.encounter.runId}`;
  return true;
}
function clearResidualRealmCombatStateV48(sl: any): void {
  if (!Game.combat) return;
  Object.assign(Game.combat, {
    enemies: [], activeWaveV42: null, activeDisplayV42: null, activeSpawnedWaveV42: null,
    realmElapsedFramesV42: 0,
    enemyStatusV42: createEnemyStatusRuntimeStateV42(Game.combat.tick ?? 0),
    heroStatusModifiersV42: null, _v46StatusSourceKey: null, _v46LastHalvedWaveId: null,
  });
  if (sl && !sl.isFallenHardcore && sl.currentNodeId === 'd0_camp' && sl.battleTrackMode !== 'waypoint') {
    if (Game.combat.hero) {
      if (Game.combat.hero.maxHp > 0) Game.combat.hero.hp = Game.combat.hero.maxHp;
      if (Game.combat.hero.maxMana > 0) Game.combat.hero.mp = Game.combat.hero.mana = Game.combat.hero.maxMana;
    }
    const lw = cr?.v4Session?.getLiveWorld?.();
    if (lw?.hero) {
      if (lw.hero.maxLife > 0) lw.hero.life = lw.hero.maxLife;
      if (lw.hero.maxMana > 0) lw.hero.mana = Math.max(0, lw.hero.maxMana - (lw.hero.reservedMana ?? 0));
    }
  }
}
async function publishRealmV42(state: RealmCharacterStateV42, valid: () => boolean, hadEncounterBefore = false): Promise<void> {
  const v41 = getRegisteredV41SessionForHostV4()!;
  const loaded = await v41.reloadFromGateway();
  if (!loaded.ok || !valid()) throw new Error(loaded.errorCode ?? 'LEASE_REVOKED_BEFORE_PUBLISH');
  const ledger = normalizePandemoniumLedgerV42(cr.getActiveRealmObj().pandemonium);
  Object.assign(Stage7Runtime, { keys: { ...ledger.keys }, organs: { ...ledger.organs }, essences: { ...ledger.essences },
    absolutionTokens: ledger.absolutionTokens, despairSigils: ledger.despairSigils, worldEventPct: ledger.worldEventPct });
  projectV41LoadoutToHostGameV4(v41);
  projectRealmStateToStage7V42(Stage7Runtime, state);
  if (state.encounter) restoreLiveRealmV42();
  else {
    const wasRestored = Boolean(state.lastTerminal && restoredScope.endsWith(`:${state.lastTerminal.runId}`));
    const endedNow = Boolean(state.lastTerminal && (hadEncounterBefore || wasRestored));
    const hasRealmWave = Game.combat?.activeWaveV42?.lootContextV42?.sourceKind === 'realm';
    if (endedNow && state.lastTerminal) {
      const sl = cr.getActiveSlot();
      Object.assign(sl, state.lastTerminal.returnLocation, { waveTicks: 0, waveStatusV46: null, navEpochV48: Math.max(0, Math.floor(Number(sl?.navEpochV48 || 0))) + 1 });
      if (state.lastTerminal.outcome === 'defeat') {
        sl.isFallenHardcore = sl.realm === 'hardcore';
        if (sl.isFallenHardcore) { Game.paused = true; if (Game.combat?.hero) Game.combat.hero.hp = 0; }
        else { sl.currentNodeId = 'd0_camp'; sl.battleTrackMode = 'expedition'; sl._manualCampHold = true; }
      }
      if (!sl.isFallenHardcore && isAtD0CampMusterV491(sl)) musterSlotBeltAtCampV491(sl, Game.combat);
      else projectSlotBeltToCombatV491(sl, Game.combat);
      cr.syncDagToLegacyMapNodes();
      clearResidualRealmCombatStateV48(sl);
      restoredScope = '';
    } else if (hasRealmWave || restoredScope) {
      const sl = cr.getActiveSlot?.();
      if (sl) sl.waveStatusV46 = null;
      clearResidualRealmCombatStateV48(sl);
      restoredScope = '';
    }
  }
  renderAll();
}
export async function runLiveRealmOperationV42(work: (ctx: EconomyTxBaseContextV42) => Promise<{ state?: RealmCharacterStateV42; receipt: unknown }>,
  runId: string, sequence = 0): Promise<boolean> {
  if (busy) return false;
  const ctx = liveEconomyContextV42(runId, sequence);
  const scope = realmScopeV42();
  busy = true;
  let success = false;
  try {
    const completed = await enqueueTrackedSettlementV4('realm_live', async (writeContext) => {
      const hadEncounter = Boolean(liveRealmStateV42().encounter);
      let result;
      try { result = await work({ ...ctx, writeContext }); }
      catch (error) {
        // Inventory can fill between the live preflight and the queued storage snapshot.
        if (!(error instanceof Error && error.message === 'STASH_CAPACITY_FULL') || !ctx.valid()) throw error;
        await publishRealmV42(liveRealmStateV42(), ctx.valid, hadEncounter);
        showToast('装备空间不足，请清理后再试。已冻结的奖励不会丢失。', 'warn');
        return;
      }
      if (!ctx.valid()) throw new Error('LEASE_REVOKED_BEFORE_PUBLISH');
      await publishRealmV42(result.state ?? liveRealmStateV42(), ctx.valid, hadEncounter);
      blockedScopes.delete(scope);
      success = true;
    });
    if (!completed) blockedScopes.add(scope);
    return success;
  } finally { busy = false; }
}
export function openLiveRealmV42(quote: ReturnType<typeof liveRealmQuoteV42>, operationId: string) {
  const current = liveRealmQuoteV42(quote.realmKind, quote.paymentKind, quote.realmKind === 'world_dclone' && quote.paymentKind === 'embers');
  if (!current.eligible || current.quoteFingerprint !== quote.quoteFingerprint) return Promise.resolve(false);
  const request = { realmKind: quote.realmKind, requestedPaymentKind: quote.paymentKind,
    forceSummon: quote.realmKind === 'world_dclone' && quote.paymentKind === 'embers',
    expectedQuoteFingerprint: quote.quoteFingerprint, atSafeWaveBoundary: true, hasPendingSettlement: false,
    playersCount: Game.playersCount || 1, checkpoint: captureRealmCheckpointV42(cr.v4Session.getLiveWorld(), Game.combat) };
  return runLiveRealmOperationV42(ctx => openRealmEncounterV42(ctx, request), operationId);
}
export function craftLiveKeyV42(quote: ReturnType<typeof liveKeyQuotesV42>[number], operationId: string) {
  return runLiveRealmOperationV42(ctx => commitSingleKeyCraftV42({ ...ctx, keyId: quote.keyId ?? '', expectedQuoteFingerprint: quote.quoteFingerprint }), operationId);
}
export function claimLiveSunderV42(selection: RealmClaimSelectionV42, operationId: string) {
  return runLiveRealmOperationV42(ctx => claimRealmSunderV42(ctx, selection), operationId);
}
export function settleLiveRealmV42(runId: string) {
  const e = liveRealmStateV42().encounter;
  if (!e || e.runId !== runId || e.phase !== 'settling' || !e.frozenReward || busy) return Promise.resolve(false);
  const warning = rewardSpaceWarning(e.frozenReward);
  if (warning) {
    showToast(warning, 'warn');
    return Promise.resolve(false);
  }
  return runLiveRealmOperationV42(ctx => commitRealmWaveClearV42(ctx), runId, e.checkpointNumber);
}
export function abandonLiveRealmV42(runId: string, outcome: 'abandon' | 'defeat' = 'abandon') {
  const e = liveRealmStateV42().encounter;
  if (!e || e.runId !== runId) return Promise.resolve(false);
  return runLiveRealmOperationV42(ctx => abandonRealmEncounterV42(ctx, outcome), runId, e.checkpointNumber);
}
/** Called before and after each real frame; storage latency pauses simulation, not frame semantics. */
export function prepareLiveRealmTickV42(): boolean {
  const e = liveRealmStateV42().encounter;
  if (!e) {
    if (realmRuntimeBusyV42()) return false;
    const quote = liveRealmQuoteV42('world_dclone');
    if (!quote.eligible) return true;
    void openLiveRealmV42(quote, `world-event:${realmScopeV42()}:${getRegisteredV41SessionForHostV4()!.getSession().rev}`);
    return false;
  }
  if (realmRuntimeBusyV42()) return false;
  if (restoredScope !== `${realmScopeV42()}:${e.runId}`) restoreLiveRealmV42();
  if (e.phase === 'settling') {
    const hooks = getShellLeaseHooksV4();
    if (e.frozenReward && !rewardSpaceWarning(e.frozenReward) && (!hooks || hooks.isActiveForNewWork?.())) {
      void settleLiveRealmV42(e.runId);
    }
    return false;
  }
  if (e.realmKind === 'wt3_pinnacle') {
    const w = cr.v4Session.getLiveWorld();
    const frame = w.frame - e.checkpoint.world.frame + (Game.combat.realmElapsedFramesV42 ?? 0);
    for (const host of Game.combat.enemies) {
      if (host.spriteKey !== 'boss_pinnacle_reaper' || host.hp <= 0) continue;
      const enemy = w.enemies.find((x: { id: string }) => x.id === host.id);
      if (!enemy) continue;
      const mechanics = reaperMechanicsV42(frame, host.maxHp, enemy.ailments.some((a: { element: string }) => a.element === 'poison' || a.element === 'phys'));
      host.resistances = enemy.resistances = [...mechanics.resistances];
      host.regenPctPerSec = 0;
      host.hp = enemy.life = Math.min(host.maxHp, host.hp + mechanics.regen);
      host.percentStrikeV42 = mechanics.percentStrike;
    }
  }
  return true;
}
export function commitLiveRealmTickV42(): void {
  const e = liveRealmStateV42().encounter;
  if (!e || busy) return;
  const cp = captureRealmCheckpointV42(cr.v4Session.getLiveWorld(), Game.combat);
  cp.combat.realmElapsedFramesV42 = (cp.combat.realmElapsedFramesV42 ?? 0) + cp.world.frame - e.checkpoint.world.frame;
  if (cp.combat.hero.hp <= 0) { void abandonLiveRealmV42(e.runId, 'defeat'); return; }
  const dead = cp.world.enemies.length > 0 && cp.world.enemies.every(x => x.life <= 0);
  void runLiveRealmOperationV42(async ctx => {
    if (!dead) return saveRealmCheckpointV42(ctx, cp, e.checkpointNumber);
    const killed = await prepareRealmWaveClearV42(ctx, cp, e.checkpointNumber, readActiveLootFilterV41(),
      Math.round(50 + getRegisteredV41SessionForHostV4()!.getCompiledLoadout().magicFindPct));
    try { return await commitRealmWaveClearV42({ ...ctx, sequence: killed.state.encounter!.checkpointNumber }); }
    catch (error) {
      if (error instanceof Error && error.message === 'STASH_CAPACITY_FULL') {
        const warning = rewardSpaceWarning(killed.state.encounter!.frozenReward!) || '秘境奖励已保存，装备空间不足，请清理后续领。';
        pushLog(warning, 'text-amber-200');
        showToast(warning, 'warn');
        return killed;
      }
      throw error;
    }
  }, e.runId, e.checkpointNumber);
}
