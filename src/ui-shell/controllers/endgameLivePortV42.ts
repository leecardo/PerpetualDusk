/** Production binding for the read-only .14 workbench and the .15 transactional host. */
import { bindEndgameUiPortV42, requestEndgameRealmV42, type EndgameUiPortV42 } from './endgameUiV42';
import { Game } from '../../core-sim/state';
import { liveRealmStateV42, liveRealmQuoteV42, liveKeyQuotesV42, liveSunderChoicesV42, realmScopeV42,
  openLiveRealmV42, craftLiveKeyV42, claimLiveSunderV42, settleLiveRealmV42, abandonLiveRealmV42,
  restoreLiveRealmV42, realmRuntimeBusyV42 } from '../../core-sim/v4/hostSession/realmLiveRuntimeV42';
import { readLiveOfflineV42 } from '../../core-sim/v4/hostSession/offlineLiveRuntimeV42';
import { ENDGAME_REALM_SPECS_V42 } from '../../core-sim/v4/hostSession/endgameRealmsDataV42';
import { getRealmSpecByKindV42 } from '../../core-sim/v4/hostSession/waypointAndRealmCatalogV42';
import { claimRealOfflineRewardsUnifiedV4 } from '../../core-sim/v4/hostSession/v41OfflineClaimCoordinatorV4';
import { getShellLeaseHooksV4 } from '../../core-sim/v4/hostSession/shellLeaseRuntimeHooksV4';
import { bindRealmStageBridgeV42 } from '../../core-sim/v4/hostSession/realmEncounterStageBridgeV42';

export const endgameLivePortV42: EndgameUiPortV42 = {
  read() {
    const state = liveRealmStateV42(), e = state.encounter;
    const quotes = ENDGAME_REALM_SPECS_V42.flatMap(spec => {
      const q = liveRealmQuoteV42(spec.realmKind);
      return q.altPaymentAvailable ? [q, liveRealmQuoteV42(spec.realmKind, 'embers', spec.realmKind === 'world_dclone')] : [q];
    });
    return { scopeId: realmScopeV42(), hasActiveLease: Boolean(realmScopeV42()) &&
      (!getShellLeaseHooksV4() || Boolean(getShellLeaseHooksV4()?.isActiveForNewWork?.())), quotes,
      keyQuotes: liveKeyQuotesV42(),
      encounter: e ? { runId: e.runId, title: e.title, phase: e.phase, waveNumber: e.waveNumber,
        totalWaves: getRealmSpecByKindV42(e.realmKind)!.totalWaves,
        pendingRewards: e.frozenReward ? ['已冻结本波奖励，续领不重抽'] : [] } : null,
      entitlement: state.sunderEntitlement?.status === 'pending' ? { id: state.sunderEntitlement.id, missingElements: liveSunderChoicesV42() } : null,
      offline: readLiveOfflineV42() };
  },
  async execute(command, context) {
    const hooks = getShellLeaseHooksV4();
    if (hooks && !hooks.isActiveForNewWork?.()) return { ok: false, message: '单活租约已失效，请恢复写权后重试。' };
    const recovering = command.kind === 'resume' || command.kind === 'settle' || command.kind === 'abandon';
    if (!context.scopeId || context.scopeId !== realmScopeV42() || (!recovering && realmRuntimeBusyV42())) return { ok: false, message: '角色、租约或事务状态已变化，请重新加载后确认。' };
    let ok = false;
    switch (command.kind) {
      case 'open': ok = await openLiveRealmV42(command.quote, context.operationId); break;
      case 'craft_key': ok = await craftLiveKeyV42(command.quote, context.operationId); break;
      case 'resume': ok = !realmRuntimeBusyV42() && liveRealmStateV42().encounter?.runId === command.runId && restoreLiveRealmV42(); if (ok) Game.paused = false; break;
      case 'settle': ok = await settleLiveRealmV42(command.runId); break;
      case 'abandon': ok = await abandonLiveRealmV42(command.runId); break;
      case 'claim_sunder': ok = await claimLiveSunderV42(command, context.operationId); break;
      case 'claim_offline': {
        const result = await claimRealOfflineRewardsUnifiedV4({ source: 'button' });
        return { ok: result.ok, message: result.ok ? '已提交离线结算。' : '离线结算未完成，请查看离线战报与待结算时长。' };
      }
    }
    return { ok, message: ok ? '已提交并恢复最新状态。' : '尚未完成；权益已保留，请检查仓库、报价或恢复状态。' };
  },
};
export function bindProductionEndgameV42(): void {
  bindEndgameUiPortV42(endgameLivePortV42);
  bindRealmStageBridgeV42({ quote: liveRealmQuoteV42, confirmAndOpen: async (kind, payment, force) => requestEndgameRealmV42(kind, payment, force) });
}
